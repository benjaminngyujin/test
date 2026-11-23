import * as React from 'react';
import * as ReactDom from 'react-dom';
import InnovationPulse from '../src/webparts/innovationPulse/components/InnovationPulse';
import { MockInnovationPulseService, Scenario, scenarios } from './MockInnovationPulseService';

function MockHost(): React.ReactElement {
  const [scenario, setScenario] = React.useState<Scenario>('populated');
  const [delay, setDelay] = React.useState(250);
  const [revision, setRevision] = React.useState(0);
  const service = React.useMemo(() => new MockInnovationPulseService(scenario, delay, window.location.origin), [scenario, delay, revision]);
  return <>
    <aside style={{ padding: '14px 24px', background: '#fff4ce', color: '#493900', fontFamily: 'Segoe UI, sans-serif' }} aria-label='Mock development controls'>
      <strong>LOCAL MOCK · Fictional data · No SharePoint connection</strong>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 16, marginTop: 10 }}>
        <label>Scenario <select value={scenario} onChange={event => setScenario(event.target.value as Scenario)}>
          {scenarios.map(value => <option key={value} value={value}>{value}</option>)}
        </select></label>
        <label>Response delay <select value={delay} onChange={event => setDelay(Number(event.target.value))}>
          <option value={0}>Instant</option><option value={250}>250 ms</option><option value={2000}>2 seconds</option>
        </select></label>
        <button type='button' onClick={() => setRevision(value => value + 1)}>Reset demo</button>
        <span>Edits rebuild automatically; refresh the browser to see changes.</span>
      </div>
    </aside>
    <InnovationPulse key={`${scenario}-${delay}-${revision}`} service={service} />
  </>;
}
ReactDom.render(<MockHost />, document.getElementById('root'));
