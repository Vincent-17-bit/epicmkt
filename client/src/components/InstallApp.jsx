import { useEffect, useState, useSyncExternalStore } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faDownload } from "@fortawesome/free-solid-svg-icons";
import { Guard } from "@epicmkt/ui";
import { installStatus, promptInstall, subscribeInstall } from "../lib/installPrompt.js";
import { t } from "../i18n/index.js";
import styles from "./InstallApp.module.css";

function Install() {
  const status = useSyncExternalStore(subscribeInstall, installStatus, () => "unavailable");
  const [steps, setSteps] = useState(false);
  useEffect(() => {
    if (status !== "ios" && status !== "manual") setSteps(false);
  }, [status]);

  if (status === "installed" || status === "unavailable") return null;

  const act = async () => {
    if (status === "ios" || status === "manual") setSteps((open) => !open);
    else await promptInstall();
  };

  return (
    <section className={styles.card} aria-labelledby="install-title">
      <div className={styles.text}>
        <h2 id="install-title" className={styles.title}>{t("footer.install.title")}</h2>
        <p className={styles.hint}>{t("footer.install.hint")}</p>
        {steps && <p className={styles.steps} role="status">{t(status === "ios" ? "footer.install.ios" : "footer.install.manual")}</p>}
      </div>
      <button type="button" className={styles.button} onClick={act} aria-expanded={status === "ios" || status === "manual" ? steps : undefined}>
        <FontAwesomeIcon icon={faDownload} aria-hidden="true" />
        <span>{t("footer.install.button")}</span>
      </button>
    </section>
  );
}

export default function InstallApp() {
  return (
    <Guard>
      <Install />
    </Guard>
  );
}
