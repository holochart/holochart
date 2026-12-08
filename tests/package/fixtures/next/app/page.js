'use client';
import { createElement, useEffect } from 'react';
import { runWorkerProbe } from '../worker-probe.js';
export default function Page() {
  useEffect(() => {
    window.holochartWorkerFixture = runWorkerProbe();
  }, []);
  return createElement('main', null, 'Holochart worker fixture');
}
