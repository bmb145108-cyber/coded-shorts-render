import React from 'react';
import {Composition} from 'remotion';
import {BridgeShort, BRIDGE_FRAMES} from './bridge/Bridge';
import {Sample} from './Sample';
import {PanamaShort} from './panama/Panama';
import {DDTankShort} from './ddtank/DDTank';
import {BoatShort} from './boat/Boat';
import {ShipCutShort} from './shipcut/ShipCut';
import {BombSkippedShort} from './bombskipped/BombSkipped';
import {TrainLoopShort} from './trainloop/TrainLoop';
import {BigBoyShort} from './bigboy/BigBoy';
import {BridgeTankShort} from './bridgetank/BridgeTank';
import {MonorailShort} from './monorail/Monorail';
import {LizibaShort} from './liziba/Liziba';
import {PilatusShort} from './pilatus/Pilatus';
import {SkyTankShort} from './skytank/SkyTank';
import {TsarShort} from './tsar/Tsar';
import {KansaiShort} from './kansai/Kansai';
import {HooverShort} from './hoover/Hoover';
import {OneWingShort} from './onewing/OneWing';
import {StickShort} from './onestick/OneStick';
import {VasaShort} from './vasa/Vasa';
import {DukwShort} from './dukw/DUKW';
export const Root: React.FC = () => (<>
  <Composition id="RefTest" component={BridgeShort} durationInFrames={180} fps={30} width={1080} height={1920} />
  <Composition id="RefFull" component={BridgeShort} durationInFrames={BRIDGE_FRAMES} fps={30} width={1080} height={1920} />
  <Composition id="Sample" component={Sample} durationInFrames={180} fps={30} width={1080} height={1920} />
  <Composition id="PanamaStills" component={PanamaShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="DDTank" component={DDTankShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Boat" component={BoatShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="BombSkipped" component={BombSkippedShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="BigBoy" component={BigBoyShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Liziba" component={LizibaShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="BridgeTank" component={BridgeTankShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Tsar" component={TsarShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Kansai" component={KansaiShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Hoover" component={HooverShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="OneWing" component={OneWingShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="SkyTank" component={SkyTankShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Pilatus" component={PilatusShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="OneStick" component={StickShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Monorail" component={MonorailShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="TrainLoop" component={TrainLoopShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="ShipCut" component={ShipCutShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="Vasa" component={VasaShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
  <Composition id="DUKW" component={DukwShort} durationInFrames={1860} fps={30} width={1080} height={1920} />
</>);
