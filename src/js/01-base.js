// Sistema do computador: o CSS esconde o que só existe no Windows (aba VPN)
if (/Mac/i.test(navigator.platform || navigator.userAgent)) document.documentElement.classList.add("os-mac");
const { invoke } = window.__TAURI__.core;
const { listen } = window.__TAURI__.event;
const dialog = window.__TAURI__.dialog;

const $ = (id) => document.getElementById(id);
const $$ = (sel) => [...document.querySelectorAll(sel)];

