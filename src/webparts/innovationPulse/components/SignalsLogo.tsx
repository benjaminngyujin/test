import * as React from 'react';
import styles from './InnovationPulse.module.scss';

export const SignalsLogo: React.FC = () => (
  <div className={styles.signalsLogo} role='img' aria-label='Signals'>
    <svg className={styles.signalsLogoMark} viewBox='0 0 62 32' aria-hidden='true'>
      <path className={styles.signalsWaveBase} d='M1 16h18l3-1 3 2 3-10 4 21 4-14 3 2h23' />
      <path className={styles.signalsWavePulse} d='M1 16h18l3-1 3 2 3-10 4 21 4-14 3 2h23' />
    </svg>
    <span className={styles.signalsWordmark} aria-hidden='true'>SIGNALS</span>
  </div>
);
