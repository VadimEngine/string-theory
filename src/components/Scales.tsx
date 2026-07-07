import { useState } from 'react'
import ScalesLearn from './ScalesLearn'
import ScalesPlay from './ScalesPlay'
import './Scales.css'

type SubTab = 'learn' | 'play'

export default function Scales() {
  const [subTab, setSubTab] = useState<SubTab>('learn')

  return (
    <div className="scales-tab">
      <div className="scales-subtabs">
        <button className={`scales-subtab-btn${subTab === 'learn' ? ' active' : ''}`}
          onClick={() => setSubTab('learn')}>Learn</button>
        <button className={`scales-subtab-btn${subTab === 'play' ? ' active' : ''}`}
          onClick={() => setSubTab('play')}>Play</button>
      </div>

      <div className={`scales-tab-panel${subTab === 'learn' ? '' : ' hidden'}`}>
        <ScalesLearn />
      </div>
      <div className={`scales-tab-panel${subTab === 'play' ? '' : ' hidden'}`}>
        <ScalesPlay />
      </div>
    </div>
  )
}
