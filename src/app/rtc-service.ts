import { Injectable, signal, WritableSignal, OnDestroy } from '@angular/core';
import * as WasmModule from '../wsam/pkg/wasm_signaling_client';

@Injectable({ providedIn: 'root' })
export class RtcService implements OnDestroy {

  id            = signal('');
  status        = signal('disconnected');
  connected     = signal(false);
  remoteStream  : WritableSignal<MediaStream | null> = signal(null);

  private pc!: RTCPeerConnection;
  private client: WasmModule.SignalingClient | null = null;
  private _myId = '';

  private rtcConfig: RTCConfiguration = {
    iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  };

  get myId(): string { return this._myId; }
  async initStream(): Promise<MediaStream> {
    return await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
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

    this.pc.onicecandidate = (e: RTCPeerConnectionIceEvent) => {
      if (e.candidate) {
        console.log('[RTC] ICE candidate → sending');
        this.assertReady();
        this.client!.send_ice_candidate(JSON.stringify({cadidate:e.candidate,id:id}));
      }
    };

    this.pc.ontrack = (e: RTCTrackEvent) => {
      console.log('[RTC] remote track received');
      this.remoteStream.set(e.streams[0]);
    };

    if (initiator) {
      await this.createAndSendOffer();
    }
  }

  private async createAndSendOffer(): Promise<void> {
    const offer = await this.pc.createOffer();
    await this.pc.setLocalDescription(offer);
    console.log('[RTC] offer created → sending');
    this.assertReady();
    this.client!.send_offer(JSON.stringify({offer:offer,id:this.id}));
  }

  private async handleIncomingOffer(data: string): Promise<void> {
    const res=JSON.parse(data);
    const offer: RTCSessionDescriptionInit = res.offer;
    if(res.id!==this.id){
    await this.pc.setRemoteDescription(new RTCSessionDescription(offer));

    const answer = await this.pc.createAnswer();
    await this.pc.setLocalDescription(answer);
    console.log('[RTC] answer created → sending');
    this.assertReady();
    this.client!.send_answer(JSON.stringify({answer:answer,id:this.id}));
    }
  }

  private async handleIncomingAnswer(data: string): Promise<void> {
    const res=JSON.parse(data);
    if(res.id!==this.id){
    const answer: RTCSessionDescriptionInit = res.answer;
    await this.pc.setRemoteDescription(new RTCSessionDescription(answer));
    console.log('[RTC] remote description set from answer');
    }
  }

  private async handleIncomingIce(data: string): Promise<void> {
    try {

    const res=JSON.parse(data);
    if(res.id!==this.id){
      const candidate: RTCIceCandidateInit = res.cadidate;
      await this.pc.addIceCandidate(new RTCIceCandidate(candidate));
      console.log('[RTC] ICE candidate added');
    }
    } catch (e) {
      console.error('[RTC] failed to add ICE candidate', e);
    }
  }

  private async connectSignaling(url: string, id: string): Promise<void> {
    if (this.client) { console.warn('[Signaling] already connected'); return; }

    this._myId = id;

    const wasm = WasmModule as any;
    const initFn = wasm['default'] ?? wasm['init'] ?? wasm['__wbg_init'] ?? null;
    if (typeof initFn === 'function') await initFn();

    const SignalingClientCtor = wasm['SignalingClient'];

    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(
        () => reject(new Error('WebSocket timeout (10s)')),
        10_000
      );

      this.client = new SignalingClientCtor(url, id);

      this.client!.on_open(() => {
        clearTimeout(timeout);
        console.log(`[Signaling] connected as '${id}'`);

       

        this.client!.on_offer((fromId: string, data: string) => {
          if (fromId === this._myId) return;          
          console.log('[Signaling] offer from', fromId);
          this.handleIncomingOffer(data);            
        });

        this.client!.on_answer((fromId: string, data: string) => {
          if (fromId === this._myId) return;
          console.log('[Signaling] answer from', fromId);
          this.handleIncomingAnswer(data);
        });

        this.client!.on_ice_candidate((fromId: string, data: string) => {
          if (fromId === this._myId) return;
          console.log('[Signaling] ice-candidate from', fromId);
          this.handleIncomingIce(data);
        });

        this.id.set(id);
        this.status.set('connected');
        this.connected.set(true);
        resolve();
      });

      if (this.client!.ready_state() === 1) {
        clearTimeout(timeout);
        resolve();
      }
    });
  }

  private assertReady(): void {
    if (!this.client || this.client.ready_state() !== 1) {
      throw new Error('[Signaling] WebSocket not open');
    }
  }
  disconnect(): void {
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