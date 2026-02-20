import { Injectable, signal, WritableSignal, OnDestroy } from '@angular/core';
import { Subject, fromEvent, filter, tap, switchMap, of, takeUntil, share } from 'rxjs';
import * as WasmModule from '../wsam/pkg/wasm_signaling_client';

@Injectable({ providedIn: 'root' })
export class RtcService implements OnDestroy {

  id           = signal('');
  status       = signal('disconnected');
  connected    = signal(false);
  remoteStream: WritableSignal<MediaStream | null> = signal(null);

  private pc!: RTCPeerConnection;
  private client: WasmModule.SignalingClient | null = null;
  private _myId = '';

 
  private destroy$ = new Subject<void>();

 
  private offer$        = new Subject<{ fromId: string; data: string }>();
  private answer$       = new Subject<{ fromId: string; data: string }>();
  private iceCandidate$ = new Subject<{ fromId: string; data: string }>();

  private rtcConfig: RTCConfiguration = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  };

  get myId(): string { return this._myId; }

  
  async initStream(): Promise<MediaStream> {
    return navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  }

  async initConnection(
    id: string,
    url: string,
    localStream: MediaStream,
    initiator: boolean
  ): Promise<void> {
    await this.connectSignaling(url, id);

    this.pc = new RTCPeerConnection(this.rtcConfig);
    localStream.getTracks().forEach(track => this.pc.addTrack(track, localStream));

    fromEvent<RTCPeerConnectionIceEvent>(this.pc, 'icecandidate').pipe(
      filter(e => !!e.candidate),
      tap(e => {
        console.log('[RTC] ICE candidate → sending');
        this.client!.send_ice_candidate(JSON.stringify(e.candidate));
      }),
      takeUntil(this.destroy$)   // auto-cleanup on disconnect
    ).subscribe();

    fromEvent<RTCTrackEvent>(this.pc, 'track').pipe(
      tap(e => {
        console.log('[RTC] remote track received');
        this.remoteStream.set(e.streams[0]);
      }),
      takeUntil(this.destroy$)
    ).subscribe();
    this.offer$.pipe(
      filter(({ fromId }) => fromId !== this._myId),
      switchMap(({ data }) => this.handleIncomingOffer(data)),
      takeUntil(this.destroy$)
    ).subscribe();

    this.answer$.pipe(
      filter(({ fromId }) => fromId !== this._myId),
      switchMap(({ data }) => this.handleIncomingAnswer(data)),
      takeUntil(this.destroy$)
    ).subscribe();

    this.iceCandidate$.pipe(
      filter(({ fromId }) => fromId !== this._myId),
      switchMap(({ data }) => this.handleIncomingIce(data)),
      takeUntil(this.destroy$)
    ).subscribe();

    if (initiator) await this.createAndSendOffer();
  }

  private async createAndSendOffer(): Promise<void> {
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    console.log('[RTC] offer → sending');
    this.client!.send_offer(JSON.stringify(offer));
  }

  private handleIncomingOffer(data: string) {
    return of(data).pipe(
      switchMap(async (d) => {
        const offer: RTCSessionDescriptionInit = JSON.parse(d);
        await this.pc.setRemoteDescription(new RTCSessionDescription(offer));
        const answer = await this.pc.createAnswer();
        await this.pc.setLocalDescription(answer);
        console.log('[RTC] answer → sending');
        this.client!.send_answer(JSON.stringify(answer));
      })
    );
  }

  private handleIncomingAnswer(data: string) {
    return of(data).pipe(
      switchMap(async (d) => {
        const answer: RTCSessionDescriptionInit = JSON.parse(d);
        await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
        console.log('[RTC] remote description set');
      })
    );
  }

  private handleIncomingIce(data: string) {
    return of(data).pipe(
      switchMap(async (d) => {
        try {
          const candidate: RTCIceCandidateInit = JSON.parse(d);
          await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
          console.log('[RTC] ICE candidate added');
        } catch (e) {
          console.error('[RTC] failed to add ICE candidate', e);
        }
      })
    );
  }


  private async connectSignaling(url: string, id: string): Promise<void> {
    if (this.client) { console.warn('[Signaling] already connected'); return; }
    this._myId = id;

    const wasm   = WasmModule as any;
    const initFn = wasm['default'] ?? wasm['init'] ?? wasm['__wbg_init'] ?? null;
    if (typeof initFn === 'function') await initFn();

    const SignalingClientCtor = wasm['SignalingClient'];

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error('WebSocket timeout (10s)')), 10_000);

      this.client = new SignalingClientCtor(url, id);

      this.client!.on_open(() => {
        clearTimeout(timeout);
        console.log(`[Signaling] connected as '${id}'`);

      
        this.client!.on_offer((fromId, data) =>
          this.offer$.next({ fromId, data })
        );
        this.client!.on_answer((fromId, data) =>
          this.answer$.next({ fromId, data })
        );
        this.client!.on_ice_candidate((fromId, data) =>
          this.iceCandidate$.next({ fromId, data })
        );

        this.id.set(id);
        this.status.set('connected');
        this.connected.set(true);
        resolve();
      });

      if (this.client!.ready_state() === 1) { clearTimeout(timeout); resolve(); }
    });
  }

  private assertReady(): void {
    if (!this.client || this.client.ready_state() !== 1) {
      throw new Error('[Signaling] WebSocket not open');
    }
  }

 
  disconnect(): void {
    this.destroy$.next();

    try { this.pc?.close(); } catch (_) {}
    try { this.client?.close(); } catch (_) {}
    try { (this.client as any)?.free(); } catch (_) {}

    this.client = null;
    this._myId  = '';
    this.status.set('disconnected');
    this.connected.set(false);
    this.remoteStream.set(null);
  }

  ngOnDestroy(): void { this.disconnect(); }
}