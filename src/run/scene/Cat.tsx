import { memo, type CSSProperties } from 'react';
import { CAT_BOX, HEAD, HEADS, LIMBS, NECK, SLEEPING, SULKING, SULKING_ARMS, type CatPart, type Size } from '../art/catParts';
import { SITTING_FRAME, SITTING_HEAD, TROPHIES, type Placed } from '../art/worn';
import { CLOSED_MOUTH, LAUGHING, mouthPaths } from '../catMouth';
import type { ObstacleId } from '../runWords';

const percent = (v: number, of: number): string => `${((v / of) * 100).toFixed(3)}%`;

/** Everything is placed in shares of the box around it, so one number, the size of the cat, scales it all. */
const within = ({ w, h }: Size, { x, y, w: width, h: height }: Size & { readonly x: number; readonly y: number }): CSSProperties => ({
  left: percent(x, w),
  top: percent(y, h),
  width: percent(width, w),
  height: percent(height, h),
});

/** Places a part in the cat's box and its joint in the part. */
const place = (part: CatPart): CSSProperties => ({ ...within(CAT_BOX, part), transformOrigin: `${percent(part.joint[0], part.w)} ${percent(part.joint[1], part.h)}` });

function Picture({ name, part }: { readonly name: string; readonly part: CatPart }) {
  return <img className={`cat__part cat__${name}`} src={part.file} style={place(part)} alt="" draggable={false} />;
}

/** A limb plays its pose inside a joint; the joint passes it on from one pose to the next, see joints.ts. */
function Limb({ name, part }: { readonly name: string; readonly part: CatPart }) {
  const { transformOrigin, ...box } = place(part);
  return (
    <span className="cat__part" style={{ ...box, transformOrigin }} data-joint>
      <img className={`cat__limb cat__${name}`} src={part.file} style={{ transformOrigin }} alt="" draggable={false} />
    </span>
  );
}

/** Trophies in the frame they were placed in. */
function Trophies({ things, frame }: { readonly things: readonly (Placed | undefined)[]; readonly frame: Size }) {
  return (
    <>
      {things.map((t) => (t ? <img key={t.file} className={`cat__part cat__trophy${t.nose ? ' cat__trophy--nose' : ''}`} src={t.file} style={{ ...within(frame, t), transform: t.turn ? `rotate(${t.turn}deg)` : undefined }} alt="" draggable={false} /> : null))}
    </>
  );
}

const onHead = (outfits: readonly ObstacleId[]): readonly (Placed | undefined)[] => outfits.map((id) => TROPHIES[id].head);

const SMILE = mouthPaths(CLOSED_MOUTH);
const LAUGH = mouthPaths(LAUGHING);

/** The face: pictures of the mascot, and over them the only things that are drawn, a live mouth and shut eyes. */
function Face() {
  return (
    <>
      {Object.entries(HEADS).map(([name, src]) => (
        <img key={name} className={`cat__face cat__face--${name}`} src={src} alt="" draggable={false} />
      ))}
      <svg className="cat__face" viewBox={`0 0 ${HEAD.w} ${HEAD.h}`} aria-hidden="true">
        <path className="cat__eyes cat__eyes--shut" d="M124 246Q152 262 180 251M262 252Q288 266 312 251" />
        <path className="cat__eyes cat__eyes--happy" d="M124 258Q151 224 180 256M262 257Q288 226 313 256" />
        <g className="cat__mouth cat__mouth--live">
          <path data-part="cavity" className="cat__cavity" />
          <path data-part="tongue" className="cat__tongue" />
          <path data-part="lip" className="cat__lip" d={SMILE.lip} />
        </g>
        <g className="cat__mouth cat__mouth--laugh">
          <path className="cat__cavity" d={LAUGH.cavity} />
          <path className="cat__tongue" d={LAUGH.tongue} />
          <path className="cat__lip" d={LAUGH.lip} />
        </g>
      </svg>
    </>
  );
}

const SITTING_STYLE: CSSProperties = {
  ...within(SULKING, SITTING_FRAME),
  transformOrigin: `${percent(SITTING_FRAME.origin[0], HEAD.w)} ${percent(SITTING_FRAME.origin[1], HEAD.h)}`,
  transform: `rotate(${SITTING_HEAD.turn}deg) scale(${SITTING_HEAD.scale})`,
};

/** The cat after a crash, and on the card: everything he has run into stays on him. Fills a box of SULKING's shape. */
export function SulkingCat({ outfits }: { readonly outfits: readonly ObstacleId[] }) {
  const vest = outfits.map((id) => TROPHIES[id].sitting);
  return (
    <>
      <img className="cat__face" src={SULKING.file} alt="" draggable={false} />
      <Trophies things={vest} frame={SULKING} />
      {vest.some(Boolean) ? <img className="cat__face" src={SULKING_ARMS} alt="" draggable={false} /> : null}
      <div className="cat__part" style={SITTING_STYLE}>
        <Trophies things={onHead(outfits)} frame={HEAD} />
      </div>
    </>
  );
}

/** Every limb is a layer of its own: the browser can then animate them without the busy main thread. */
export const Cat = memo(function Cat({ outfits }: { readonly outfits: readonly ObstacleId[] }) {
  const { body, 'arm-front': armFront, ...behind } = LIMBS;
  return (
    <div className="cat">
      <div className="cat__shadow" data-part="shadow" />
      <div className="cat__lift" data-part="lift">
        <div className="cat__spin" data-part="spin">
          <div className="cat__squash" data-part="squash">
            <div className="cat__crouch">
              <div className="cat__whole" data-joint>
                <div className="cat__puppet">
                  <div className="cat__trunk" style={{ transformOrigin: `${percent(NECK[0], CAT_BOX.w)} ${percent(NECK[1], CAT_BOX.h)}` }}>
                    {Object.entries(behind).map(([name, part]) => (
                      <Limb key={name} name={name} part={part} />
                    ))}
                    <Picture name="body" part={body} />
                    <div className="cat__part" style={within(CAT_BOX, body)}>
                      <Trophies things={outfits.map((id) => TROPHIES[id].body)} frame={body} />
                    </div>
                    <Limb name="arm-front" part={armFront} />
                  </div>
                  <div className="cat__part cat__head" style={place(HEAD)} data-part="head">
                    <Face />
                    <Trophies things={onHead(outfits)} frame={HEAD} />
                  </div>
                </div>
              </div>
              <div className="cat__sitting" style={within(CAT_BOX, SULKING)}>
                <SulkingCat outfits={outfits} />
              </div>
              <div className="cat__lying">
                <Picture name="sleep" part={SLEEPING} />
              </div>
            </div>
          </div>
        </div>
        <div className="cat__stars" aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      </div>
    </div>
  );
});
