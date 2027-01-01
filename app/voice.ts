// Voice between the players of a room: every two devices talk to each other directly (WebRTC, sound only). The
// server only passes on the first messages: "hi" from whoever comes in, then one offer and one answer per pair,
// each sent when all its addresses are known, because messages travel with the room's polling. The player in
// the lower seat makes the offer. The microphone starts off; until it is allowed, one can listen. Whether a
// microphone is on is told over the connection itself.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { RoomView, Signal, Talk } from './useRoom';

type Peer = { sid: string; pc: RTCPeerConnection; sender: RTCRtpSender | null; line: RTCDataChannel | null; audio: HTMLAudioElement | null; mic: boolean; up: boolean };
export type VoiceState = { works: boolean; mic: boolean; denied: boolean; peers: Record<number, { up: boolean; mic: boolean }>; toggle: () => void };

const works = () => typeof RTCPeerConnection === 'function' && !!navigator.mediaDevices?.getUserMedia;
const TRIES = 4;

class Voice {
  sid = Math.random().toString(36).slice(2, 12);
  peers = new Map<number, Peer>();
  tries = new Map<number, number>();
  greeted = new Set<string>();
  track: MediaStreamTrack | null = null;
  closed = false;
  queue: Promise<unknown> = Promise.resolve();

  constructor(private me: number, private ice: RTCIceServer[], private send: (to: number, body: string) => void, private changed: () => void) {
    this.tell(-1, { t: 'hi' });
  }

  tell(to: number, m: Record<string, unknown>) { this.send(to, JSON.stringify({ ...m, sid: this.sid })); }

  /* one message after the other: an answer must not overtake its offer */
  hear(s: Signal) {
    this.queue = this.queue.then(() => this.handle(s.from, JSON.parse(s.body))).catch(() => { /* not ours, or out of date */ });
  }

  async handle(from: number, m: { t: string; sid: string; to?: string; sdp?: string }) {
    if (this.closed) return;
    const peer = this.peers.get(from);
    if (m.t === 'hi') {
      if (peer?.sid === m.sid) return;
      this.tries.delete(from);
      if (this.me < from) await this.offer(from, m.sid);
      else if (!this.greeted.has(m.sid)) {
        this.greeted.add(m.sid);
        this.tell(from, { t: 'hi' });
      }
    } else if (m.to !== this.sid) return;
    else if (m.t === 'offer') {
      const p = this.make(from, m.sid);
      p.pc.ondatachannel = (e) => this.wire(p, e.channel);
      await p.pc.setRemoteDescription({ type: 'offer', sdp: m.sdp });
      const way = p.pc.getTransceivers()[0];
      way.direction = 'sendrecv';
      p.sender = way.sender;
      await p.sender.replaceTrack(this.track);
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await this.ready(p.pc);
      this.tell(from, { t: 'answer', to: m.sid, sdp: p.pc.localDescription?.sdp });
    } else if (m.t === 'answer' && peer && peer.sid === m.sid && peer.pc.signalingState === 'have-local-offer') {
      await peer.pc.setRemoteDescription({ type: 'answer', sdp: m.sdp });
    }
  }

  async offer(seat: number, sid: string) {
    const p = this.make(seat, sid);
    p.sender = p.pc.addTransceiver('audio', { direction: 'sendrecv' }).sender;
    await p.sender.replaceTrack(this.track);
    this.wire(p, p.pc.createDataChannel('mic'));
    await p.pc.setLocalDescription(await p.pc.createOffer());
    await this.ready(p.pc);
    if (this.peers.get(seat) === p) this.tell(seat, { t: 'offer', to: sid, sdp: p.pc.localDescription?.sdp });
  }

  make(seat: number, sid: string): Peer {
    this.drop(seat);
    const pc = new RTCPeerConnection({ iceServers: this.ice });
    const p: Peer = { sid, pc, sender: null, line: null, audio: null, mic: false, up: false };
    this.peers.set(seat, p);
    pc.ontrack = (e) => {
      const audio = new Audio();
      audio.autoplay = true;
      audio.srcObject = new MediaStream([e.track]);
      audio.play().catch(() => { /* allowed with the next tap: resume() */ });
      p.audio = audio;
    };
    pc.onconnectionstatechange = () => {
      if (this.peers.get(seat) !== p) return;
      p.up = pc.connectionState === 'connected';
      if (p.up) this.tries.delete(seat);
      if (pc.connectionState === 'failed' && this.me < seat) {
        const n = (this.tries.get(seat) || 0) + 1;
        this.tries.set(seat, n);
        if (n < TRIES) window.setTimeout(() => { if (!this.closed && this.peers.get(seat) === p) this.queue = this.queue.then(() => this.offer(seat, sid)).catch(() => {}); }, 1500 * n);
      }
      this.changed();
    };
    return p;
  }

  wire(p: Peer, line: RTCDataChannel) {
    p.line = line;
    line.onopen = () => line.send(this.micOn() ? '1' : '0');
    line.onmessage = (e) => { p.mic = e.data === '1'; this.changed(); };
  }

  /* all addresses known, or long enough waited for them */
  ready(pc: RTCPeerConnection) {
    return new Promise<void>((done) => {
      if (pc.iceGatheringState === 'complete') { done(); return; }
      const id = window.setTimeout(done, 2500);
      pc.addEventListener('icegatheringstatechange', () => { if (pc.iceGatheringState === 'complete') { window.clearTimeout(id); done(); } });
    });
  }

  micOn() { return !!this.track && this.track.enabled; }

  async setMic(on: boolean) {
    for (const p of this.peers.values()) p.audio?.play().catch(() => {});
    if (on && (!this.track || this.track.readyState === 'ended')) {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
      const track = stream.getAudioTracks()[0];
      if (this.closed) { track.stop(); return; }
      this.track = track;
      for (const p of this.peers.values()) await p.sender?.replaceTrack(track);
    }
    if (this.track) this.track.enabled = on;
    for (const p of this.peers.values()) if (p.line?.readyState === 'open') p.line.send(on ? '1' : '0');
    this.changed();
  }

  drop(seat: number) {
    const p = this.peers.get(seat);
    if (!p) return;
    this.peers.delete(seat);
    p.audio?.pause();
    if (p.audio) p.audio.srcObject = null;
    p.pc.close();
  }

  close() {
    this.closed = true;
    for (const seat of [...this.peers.keys()]) this.drop(seat);
    this.track?.stop();
  }
}

export function useVoice(room: RoomView, talk: Talk | null, hear: { current: ((s: Signal) => void) | null }, send: (to: number, body: string) => void): VoiceState | null {
  const voice = useRef<Voice | null>(null);
  const [, tick] = useState(0);
  const [denied, setDenied] = useState(false);
  const me = room ? room.you : -1;
  useEffect(() => {
    if (!talk || me < 0 || !works()) return undefined;
    const v = new Voice(me, talk.ice, send, () => tick((x) => x + 1));
    voice.current = v;
    hear.current = (s) => v.hear(s);
    return () => { hear.current = null; voice.current = null; v.close(); };
  }, [talk, me]);
  /* who left the room is gone from the line too */
  useEffect(() => {
    if (voice.current) room.seats.forEach((s: RoomView, i: number) => { if (!s || s.bot) voice.current!.drop(i); });
  }, [room?.ver]);
  if (!room?.opts.voice || me < 0 || !['playing', 'finished'].includes(room.status)) return null;
  const v = voice.current;
  return {
    works: works(), mic: !!v?.micOn(), denied,
    peers: Object.fromEntries([...(v?.peers || [])].map(([seat, p]) => [seat, { up: p.up, mic: p.up && p.mic }])),
    toggle: () => { if (v) v.setMic(!v.micOn()).then(() => setDenied(false), () => setDenied(true)); },
  };
}
