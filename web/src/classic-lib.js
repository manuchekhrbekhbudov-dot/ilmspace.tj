// Коди пештара (web/classic/src) дар компютер ба ҷои lib.js-и худ ҳаминро мегирад (scripts/build.js):
// намуд — пештара (parts.js), кор — умумӣ: API, хабарҳои зинда, нусхаи маҳаллӣ, соати сервер ва мавзӯъ дар ҳарду намуд як аст.
export { html, render, useState, useEffect, useRef, useCallback, api, store, uuid, deviceId, toast, useEvents, useLoad, fTime, fDate, fDateTime, lineDiff, serverNow, useTick, TOPIC } from './lib.js';
export { switchTheme as toggleTheme } from './motion.js';
export * from '../classic/src/parts.js';
