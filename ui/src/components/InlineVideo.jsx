import { useEffect, useRef, useState } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faExpand, faForwardStep, faUpRightFromSquare } from "@fortawesome/free-solid-svg-icons";
import { resizedUrl } from "../lib/imageUrl.js";
import { inPip, pipSupported, safePause, togglePip, useExclusivePlayback } from "../lib/videoRules.js";
import Guard from "./Guard.jsx";
import styles from "./InlineVideo.module.css";

export default function InlineVideo({ clip, visible, hasNext, onNext, onEnlarge, text }) {
  const ref = useRef(null);
  const [canPop, setCanPop] = useState(false);
  const [failed, setFailed] = useState(false);
  useExclusivePlayback(ref);

  useEffect(() => {
    setFailed(false);
    setCanPop(pipSupported(ref.current));
  }, [clip.id]);

  useEffect(() => {
    if (visible) return;
    const el = ref.current;
    if (el && !inPip(el)) safePause(el);
  }, [visible]);

  const pop = async () => {
    try {
      await togglePip(ref.current);
    } catch {
      setCanPop(false);
    }
  };

  const enlarge = () => {
    const el = ref.current;
    const at = el?.currentTime ?? 0;
    const playing = Boolean(el) && !el.paused && !el.ended;
    safePause(el);
    onEnlarge(at, playing);
  };

  return (
    <div className={styles.frame} hidden={!visible}>
      {failed ? (
        <p className={styles.failed} role="status">{text.videoError}</p>
      ) : (
        <video
          key={clip.id}
          ref={ref}
          className={styles.video}
          src={clip.url}
          poster={clip.poster ? resizedUrl(clip.poster, 1200) : undefined}
          controls
          autoPlay
          playsInline
          preload="auto"
          aria-label={clip.caption || text.videos}
          onError={() => setFailed(true)}
        />
      )}
      <Guard>
        <div className={styles.tools}>
          {canPop && !failed && (
            <button type="button" className={styles.tool} onClick={pop} aria-label={text.popOut}>
              <FontAwesomeIcon icon={faUpRightFromSquare} aria-hidden="true" />
            </button>
          )}
          {hasNext && (
            <button type="button" className={styles.tool} onClick={onNext} aria-label={text.nextVideo}>
              <FontAwesomeIcon icon={faForwardStep} aria-hidden="true" />
            </button>
          )}
          <button type="button" className={styles.tool} onClick={enlarge} aria-label={text.enlargeVideo}>
            <FontAwesomeIcon icon={faExpand} aria-hidden="true" />
          </button>
        </div>
      </Guard>
    </div>
  );
}
