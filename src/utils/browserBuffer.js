import { Buffer } from "buffer";

// Some editor/export dependencies use the Node Buffer API in the browser.
// Replace incomplete globals (the old bootstrap used an empty array).
if (typeof globalThis.Buffer?.isBuffer !== "function" || typeof globalThis.Buffer?.from !== "function") {
    globalThis.Buffer = Buffer;
}
