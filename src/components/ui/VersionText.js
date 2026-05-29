'use client';

import { useEffect, useState } from 'react';

export default function VersionText({ fallback, prefix = '', className = '' }) {
  const [version, setVersion] = useState(fallback);

  useEffect(() => {
    let alive = true;

    async function loadVersion() {
      try {
        const res = await fetch(`/api/version?t=${Date.now()}`, {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
        });
        if (!res.ok) return;
        const data = await res.json();
        if (alive && data?.version) setVersion(data.version);
      } catch {
        // Keep the bundled fallback if the version endpoint is unavailable.
      }
    }

    loadVersion();
    return () => { alive = false; };
  }, []);

  return <span className={className}>{prefix}{version}</span>;
}
