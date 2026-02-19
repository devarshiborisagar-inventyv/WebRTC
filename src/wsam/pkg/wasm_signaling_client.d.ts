/* tslint:disable */
/* eslint-disable */

export class SignalingClient {
    free(): void;
    [Symbol.dispose](): void;
    close(): void;
    id(): string;
    /**
     * `url`  – WebSocket URL e.g. "ws://localhost:9001"
     * `id`   – unique client identifier sent to the server on connect
     */
    constructor(url: string, id: string);
    on_answer(callback: Function): void;
    on_ice_candidate(callback: Function): void;
    on_offer(callback: Function): void;
    on_open(callback: Function): void;
    /**
     * Returns the WebSocket readyState (0=CONNECTING 1=OPEN 2=CLOSING 3=CLOSED)
     */
    ready_state(): number;
    send_answer(data: string): void;
    send_ice_candidate(data: string): void;
    send_offer(data: string): void;
}
