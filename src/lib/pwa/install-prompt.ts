"use client";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

type Listener = (prompt: BeforeInstallPromptEvent | null) => void;

let cachedPrompt: BeforeInstallPromptEvent | null = null;
const listeners = new Set<Listener>();

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return cachedPrompt;
}

export function setDeferredInstallPrompt(prompt: BeforeInstallPromptEvent | null): void {
  cachedPrompt = prompt;
  listeners.forEach((listener) => listener(cachedPrompt));
}

export function subscribeInstallPrompt(listener: Listener): () => void {
  listeners.add(listener);
  listener(cachedPrompt);
  return () => {
    listeners.delete(listener);
  };
}
