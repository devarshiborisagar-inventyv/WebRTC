import { Component, inject, signal, WritableSignal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { RtcService } from './rtc-service';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet,FormsModule],
  
  templateUrl: './app.html',
  styleUrl: './app.css'
})
export class App {
  protected readonly title = signal('rtc');

  offer: string = '';
  answer: string = '';
  ice: string = '';


  rtcservice=inject(RtcService);
  localStream: WritableSignal<MediaStream | null> = signal(null);

  async ngOnInit(){
    this.localStream.set(await this.rtcservice.initStream());
    await this.rtcservice.initConnection();
  }



}
