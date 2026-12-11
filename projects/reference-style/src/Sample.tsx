import React from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame} from 'remotion';
import {BridgeShort} from './bridge/Bridge';
const chunks = ['This army','had no','soldiers.','Its tanks','were balloons,','and the enemy','believed','every one.'];
const bounds = [0,24,44,60,84,118,150,164,180];
export const Sample: React.FC = () => {
  const frame = useCurrentFrame();
  const idx = bounds.findIndex((b,i)=>frame>=b && frame<bounds[i+1]);
  return (
    <AbsoluteFill style={{background:'#cfe3f2',fontFamily:'Arial Black, Arial, sans-serif'}}>
      <Audio src={staticFile('sample-audio.mp3')} />
      <Sequence from={-480} durationInFrames={660}><BridgeShort /></Sequence>
      <div style={{position:'absolute',top:54,left:44,color:'rgba(255,255,255,0.9)',fontSize:28,fontWeight:900,letterSpacing:3,textShadow:'0 2px 8px rgba(0,0,0,0.55)'}}>Ø CODED SHORTS</div>
      <div style={{position:'absolute',left:60,right:60,top:'79%',textAlign:'center',color:'#fff',fontSize:56,fontWeight:900,textShadow:'3px 0 0 #000,-3px 0 0 #000,0 3px 0 #000,0 -3px 0 #000,0 6px 18px rgba(0,0,0,0.7)'}}>{chunks[idx] ?? ''}</div>
    </AbsoluteFill>
  );
};
