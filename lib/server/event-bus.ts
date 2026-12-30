import { EventEmitter } from 'node:events';
import type { WorkforceEvent } from '../types';

const globalForEvents = globalThis as unknown as {
  __agentHqEventBus?: EventEmitter;
};

export function getEventBus(): EventEmitter {
  if (!globalForEvents.__agentHqEventBus) {
    const emitter = new EventEmitter();
    emitter.setMaxListeners(100);
    globalForEvents.__agentHqEventBus = emitter;
  }
  return globalForEvents.__agentHqEventBus;
}

export function broadcastWorkforceEvent(event: WorkforceEvent): void {
  getEventBus().emit('workforce_event', event);
}

export function subscribeWorkforceEvents(listener: (event: WorkforceEvent) => void): () => void {
  const bus = getEventBus();
  bus.on('workforce_event', listener);
  return () => {
    bus.off('workforce_event', listener);
  };
}
