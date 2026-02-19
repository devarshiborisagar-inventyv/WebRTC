/* @ts-self-types="./wasm_signaling_client.d.ts" */

import * as wasm from "./wasm_signaling_client_bg.wasm";
import { __wbg_set_wasm } from "./wasm_signaling_client_bg.js";
__wbg_set_wasm(wasm);
wasm.__wbindgen_start();
export {
    SignalingClient
} from "./wasm_signaling_client_bg.js";
