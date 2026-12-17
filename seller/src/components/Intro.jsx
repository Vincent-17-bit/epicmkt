import ui from "../styles/ui.module.css";

// One short line under a page title. Long explanations belong in Help, so there is nothing to expand here.
export default function Intro({ children }) {
  return (
    <div className={ui.intro}>
      <p className={ui.introText}>{children}</p>
    </div>
  );
}
