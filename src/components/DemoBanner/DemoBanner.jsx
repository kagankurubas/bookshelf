import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { onDemoWriteBlocked } from '../../lib/demoMode';
import './DemoBanner.css';

// How long the "not saved" notice stays after a refused write.
export const BLOCKED_NOTICE_MS = 5000;

// Shown for the whole demo session. A refused write anywhere in the app
// swaps in the read-only notice for a few seconds.
function DemoBanner() {
  const { t } = useTranslation();
  const [blockedAt, setBlockedAt] = useState(null);

  useEffect(() => onDemoWriteBlocked(() => setBlockedAt(Date.now())), []);

  useEffect(() => {
    if (blockedAt === null) return undefined;
    const timer = setTimeout(() => setBlockedAt(null), BLOCKED_NOTICE_MS);
    return () => clearTimeout(timer);
  }, [blockedAt]);

  return (
    <div className={`demo-banner${blockedAt !== null ? ' demo-banner--blocked' : ''}`} role="status">
      {blockedAt !== null ? t('demo.readOnly') : t('demo.banner')}
    </div>
  );
}

export default DemoBanner;
