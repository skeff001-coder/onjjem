// The scrolling world: a still sky with four strips in front, each moving at its own speed.
import React, { forwardRef, useImperativeHandle, useMemo, useRef } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import type { ImageSourcePropType } from 'react-native';
import type { WorldId } from './catalog';
import { place } from './place';

type Art = { sky: ImageSourcePropType; far: ImageSourcePropType; mid: ImageSourcePropType; near: ImageSourcePropType; ground: ImageSourcePropType; thumb: ImageSourcePropType };

export const SCENES: Record<WorldId, Art> = {
  forest: { sky: require('../assets/scenes/forest/sky.jpg'), far: require('../assets/scenes/forest/far.png'), mid: require('../assets/scenes/forest/mid.png'), near: require('../assets/scenes/forest/near.png'), ground: require('../assets/scenes/forest/ground.png'), thumb: require('../assets/scenes/forest/thumb.jpg') },
  space: { sky: require('../assets/scenes/space/sky.jpg'), far: require('../assets/scenes/space/far.png'), mid: require('../assets/scenes/space/mid.png'), near: require('../assets/scenes/space/near.png'), ground: require('../assets/scenes/space/ground.png'), thumb: require('../assets/scenes/space/thumb.jpg') },
  ocean: { sky: require('../assets/scenes/ocean/sky.jpg'), far: require('../assets/scenes/ocean/far.png'), mid: require('../assets/scenes/ocean/mid.png'), near: require('../assets/scenes/ocean/near.png'), ground: require('../assets/scenes/ocean/ground.png'), thumb: require('../assets/scenes/ocean/thumb.jpg') },
  city: { sky: require('../assets/scenes/city/sky.jpg'), far: require('../assets/scenes/city/far.png'), mid: require('../assets/scenes/city/mid.png'), near: require('../assets/scenes/city/near.png'), ground: require('../assets/scenes/city/ground.png'), thumb: require('../assets/scenes/city/thumb.jpg') },
  desert: { sky: require('../assets/scenes/desert/sky.jpg'), far: require('../assets/scenes/desert/far.png'), mid: require('../assets/scenes/desert/mid.png'), near: require('../assets/scenes/desert/near.png'), ground: require('../assets/scenes/desert/ground.png'), thumb: require('../assets/scenes/desert/thumb.jpg') },
  arctic: { sky: require('../assets/scenes/arctic/sky.jpg'), far: require('../assets/scenes/arctic/far.png'), mid: require('../assets/scenes/arctic/mid.png'), near: require('../assets/scenes/arctic/near.png'), ground: require('../assets/scenes/arctic/ground.png'), thumb: require('../assets/scenes/arctic/thumb.jpg') },
  volcano: { sky: require('../assets/scenes/volcano/sky.jpg'), far: require('../assets/scenes/volcano/far.png'), mid: require('../assets/scenes/volcano/mid.png'), near: require('../assets/scenes/volcano/near.png'), ground: require('../assets/scenes/volcano/ground.png'), thumb: require('../assets/scenes/volcano/thumb.jpg') },
  candy: { sky: require('../assets/scenes/candy/sky.jpg'), far: require('../assets/scenes/candy/far.png'), mid: require('../assets/scenes/candy/mid.png'), near: require('../assets/scenes/candy/near.png'), ground: require('../assets/scenes/candy/ground.png'), thumb: require('../assets/scenes/candy/thumb.jpg') },
};

// [width, height, distance from the bottom, speed compared with the obstacles]
const STRIPS = {
  far: [720, 420, 80, 0.07],
  mid: [640, 340, 80, 0.18],
  near: [560, 230, 78, 0.42],
  ground: [480, 104, 0, 1],
} as const;
type Strip = keyof typeof STRIPS;
const ORDER: Strip[] = ['far', 'mid', 'near', 'ground'];

/** Scenery is drawn for a tall phone and shrinks to fit shorter screens. */
export const sceneScale = (height: number) => Math.max(0.52, Math.min(1.14, height / 852));
/** Height of the ground line above the bottom of the screen. */
export const groundHeight = (height: number) => 84 * sceneScale(height);

export type SceneHandle = { scroll(distance: number): void };
type Props = { world: WorldId; width: number; height: number };

export const Scene = React.memo(
  forwardRef<SceneHandle, Props>(function Scene({ world, width, height }, ref) {
    const nodes = useRef<Partial<Record<Strip, View | null>>>({});
    const k = sceneScale(height);
    const art = SCENES[world];

    useImperativeHandle(ref, () => ({
      scroll(distance) {
        for (const s of ORDER) {
          const [w, , , speed] = STRIPS[s];
          place(nodes.current[s], -((distance * speed) % Math.round(w * k)), 0);
        }
      },
    }), [k]);

    const strips = useMemo(
      () =>
        ORDER.map((s) => {
          const [w, h, bottom] = STRIPS[s];
          const tile = Math.round(w * k);
          const n = Math.ceil(width / tile) + 1;
          return (
            <View
              key={s}
              ref={(v) => { nodes.current[s] = v; }}
              style={{ position: 'absolute', left: 0, bottom: bottom * k, width: tile * n, height: h * k }}
            >
              {Array.from({ length: n }, (_, i) => (
                // each picture tucks slightly under the next one, so no hairline can show between them
                <Image key={i} source={art[s]} resizeMode="stretch" style={{ position: 'absolute', left: i * tile, top: 0, width: tile + 1.5, height: h * k }} />
              ))}
            </View>
          );
        }),
      [art, k, width],
    );

    return (
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden', backgroundColor: '#0B1028' }]}>
        <Image source={art.sky} resizeMode="cover" style={{ position: 'absolute', width, height }} />
        {strips}
      </View>
    );
  }),
);
