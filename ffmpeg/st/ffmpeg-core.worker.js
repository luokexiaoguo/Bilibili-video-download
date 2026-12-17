// Stub worker for the single-threaded FFmpeg core.
//
// ffmpeg.min.js derives the worker path by replacing "ffmpeg-core.js" with
// "ffmpeg-core.worker.js" in the core path and fetches it before instantiating
// the core. The single-threaded build has no pthread support and never spawns
// a worker, so this file exists only to satisfy that fetch. It must not throw
// when evaluated.
//
// Do NOT replace this with the real ffmpeg-core.worker.js — that one expects
// Atomics and Module.PThread, which the ST core does not provide.
