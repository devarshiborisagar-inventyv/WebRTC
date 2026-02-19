import { Component, OnDestroy, ViewChild, ElementRef, effect } from '@angular/core';
import { CommonModule, NgIf } from '@angular/common';
import { RtcService } from './rtc-service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule,FormsModule],
  templateUrl: './app.html',
})
export class App implements OnDestroy {
  @ViewChild('localVideo')  localVideoRef!: ElementRef<HTMLVideoElement>;
  @ViewChild('remoteVideo') remoteVideoRef!: ElementRef<HTMLVideoElement>;
  id="";
  constructor(readonly svc: RtcService) {
    // Reactively attach remote stream to video element whenever signal changes
    effect(() => {
      const stream = this.svc.remoteStream();
      if (stream && this.remoteVideoRef) {
        this.remoteVideoRef.nativeElement.srcObject = stream;
      }
    });
  }

  async startCall() {
    const local = await this.svc.initStream();
    this.localVideoRef.nativeElement.srcObject = local;
    await this.svc.initConnection(this.id,'ws://localhost:9001', local, true);
  }

  hangUp() { this.svc.disconnect(); }

  ngOnDestroy() { this.svc.disconnect(); }
}