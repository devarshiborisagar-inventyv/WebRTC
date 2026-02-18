import { Injectable, signal, Signal, WritableSignal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class RtcService {


  localStream!:MediaStream;

  remoteStream:WritableSignal<MediaStream | null> = signal(null);

   private rtcConfig: RTCConfiguration = {
    iceServers: [
      { urls: 'stun:dummy-stun-server.com:3478' },
    ]
  }
  
  private pc=new RTCPeerConnection(this.rtcConfig);

  async initStream(){
     this.localStream=await navigator.mediaDevices.getUserMedia({
      video:true,
      audio:true
    })
    return this.localStream;
  }

  async initConnection(){

    this.localStream.getTracks().forEach(track => {
      this.pc.addTrack(track,this.localStream);
    });

    await this.sendOffer();

    this.pc.onicecandidate=(event:RTCPeerConnectionIceEvent)=>{
      if(event.candidate){
      this.sendIce(event.candidate);

    }
  }

  this.pc.ontrack=(event)=>{
    this.remoteStream.set(event.streams[0]);
  }

  }


  async sendOffer(){
    const offer=await this.pc.createOffer();
    const offerStr=JSON.stringify(offer);
    this.pc.setLocalDescription(offer);
    console.log(offerStr);
  }

  async sendAns(){
    
    const ans=await this.pc.createAnswer();
    this.pc.setLocalDescription(ans);

    const ansStr=JSON.stringify(ans);
    console.log(ansStr);
  }

  sendIce(candidate:RTCIceCandidate){

    const strCandidate=JSON.stringify(candidate);
    console.log(strCandidate);

  }

  async handleOffer(strOffer:string){

    const obj=JSON.parse(strOffer);

    this.pc.setRemoteDescription(obj);

    await this.sendAns();

  }

  handleAns(strAns:string,strCandidate:string){

    const obj=JSON.parse(strAns);

    this.pc.setRemoteDescription(obj);
    // const obj2=JSON.parse(strCandidate);
    // this.pc.addIceCandidate(obj2);
    console.log(this.remoteStream);
  }

  handleIce(strCandidate:string){
    const obj=JSON.parse(strCandidate);
    this.pc.addIceCandidate(obj);

  }


}
