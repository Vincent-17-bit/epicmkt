import { useState } from "react";
import { Link } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faCircleCheck, faCopy } from "@fortawesome/free-solid-svg-icons";
import { Button } from "@epicmkt/ui";
import { routes } from "../../config/routes.js";
import styles from "./success.module.css";

export default function SuccessScreen({ referenceNo, email, remembered }) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(referenceNo);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };
  return (
    <section className={styles.wrap} aria-labelledby="done-title">
      <FontAwesomeIcon icon={faCircleCheck} className={styles.tick} />
      <h1 id="done-title">Application received</h1>
      <p>Keep this reference number. You need it to check your application.</p>
      <p className={styles.ref} aria-label={`Reference number ${referenceNo}`}>
        {referenceNo}
      </p>
      <Button variant="secondary" icon={faCopy} onClick={copy}>
        {copied ? "Copied" : "Copy"}
      </Button>
      <p role="status" className={styles.sent}>
        A copy was sent to {email}.
      </p>
      {remembered && <p className={styles.sent}>This device is remembered for 30 days, so you can check your application here without a code.</p>}
      <ol className={styles.next}>
        <li>We review your application. You may be asked to correct items.</li>
        <li>When approved, you pay the monthly fee (M-Pesa in Kenya, bank transfer elsewhere).</li>
        <li>After payment is confirmed, we send your login details by SMS or WhatsApp.</li>
      </ol>
      <div className={styles.links}>
        <Button as={Link} to={routes.applyStatus}>
          Check my application
        </Button>
        <Button as={Link} to="/" variant="secondary">
          Home
        </Button>
      </div>
    </section>
  );
}
