import React from 'react';
import {AbsoluteFill, Audio, Composition, staticFile} from 'remotion';
import {CONFIG} from './config';
import {Opener} from './opener';
import {useCurrentFrame} from 'remotion';

const MG: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <AbsoluteFill style={{background: '#0E0F13'}}>
      <Opener f={f} />
      {CONFIG.music ? <Audio src={staticFile(CONFIG.music)} /> : null}
    </AbsoluteFill>
  );
};
export const RemotionRoot: React.FC = () => <Composition id="MG" component={MG} fps={30} width={1920} height={1080} durationInFrames={416} />;
