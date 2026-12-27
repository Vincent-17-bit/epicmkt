import { Link, useSearchParams } from "react-router-dom";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faEnvelope, faFilePdf, faLightbulb, faMagnifyingGlass, faPhone, faStore } from "@fortawesome/free-solid-svg-icons";
import { faWhatsapp } from "@fortawesome/free-brands-svg-icons";
import { formatPhoneIntl, telLink, whatsappLink } from "@epicmkt/shared";
import InfoPage from "../components/info/InfoPage.jsx";
import { Button } from "@epicmkt/ui";
import { usePageTitle } from "../hooks/usePageTitle.js";
import { routes } from "../config/routes.js";
import { useSiteContact } from "../api/siteContact.js";
import { readSuggestion } from "../lib/suggestion.js";
import styles from "./Contact.module.css";

// Ready-made messages the rest of the site can link to with /contact?topic=<key>.
const TOPICS = {
  plans: {
    subject: "Pricing PDF request",
    note: "Hello EpicMKT support, I need to get the PDF for pricing on the listings.",
    title: "Get the plans PDF",
    intro: "Ask EpicMKT support for the PDF with the plans and prices for every type of business."
  }
};

const buildChannels = ({ email, phone, whatsapp }, message, requesting) =>
  [
    email && {
      key: "email",
      title: "Email us",
      label: requesting ? "Send by email" : email,
      href: message ? `mailto:${email}?subject=${encodeURIComponent(message.subject)}&body=${encodeURIComponent(message.note)}` : `mailto:${email}`,
      icon: faEnvelope
    },
    phone && { key: "phone", title: "Call us", label: requesting ? `Call ${formatPhoneIntl(phone)}` : formatPhoneIntl(phone), href: telLink(phone), icon: faPhone },
    whatsapp && {
      key: "whatsapp",
      title: "WhatsApp",
      label: requesting ? "Send on WhatsApp" : "Chat on WhatsApp",
      href: whatsappLink(whatsapp, message?.note),
      icon: faWhatsapp,
      external: true
    }
  ].filter(Boolean);

export default function Contact() {
  usePageTitle("Contact");
  const contact = useSiteContact();
  const [params] = useSearchParams();
  const suggestion = readSuggestion(params);
  const topicKey = params.get("topic") ?? "";
  const topic = !suggestion && Object.prototype.hasOwnProperty.call(TOPICS, topicKey) ? TOPICS[topicKey] : null;
  const message = suggestion ? { subject: "Listing suggestion", note: suggestion.note } : topic;
  const channels = buildChannels(contact, message, Boolean(topic));
  // WhatsApp leads on the request card: it is how most visitors will reach us and the message is already written.
  const ordered = topic ? [...channels].sort((x, y) => Number(y.key === "whatsapp") - Number(x.key === "whatsapp")) : channels;
  const buttons = ordered.length ? (
    <div className={styles.channels}>
      {ordered.map((channel, index) => (
        <Button
          key={channel.key}
          as="a"
          href={channel.href}
          icon={channel.icon}
          size={topic ? "lg" : undefined}
          variant={(topic ? index === 0 : channel.key === "email") ? "primary" : "secondary"}
          {...(channel.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
        >
          {channel.label}
        </Button>
      ))}
    </div>
  ) : (
    <p>Contact details are not available right now. Please check back soon.</p>
  );

  if (topic) {
    return (
      <InfoPage eyebrow="Contact" icon={faEnvelope} narrow title={topic.title} intro={topic.intro}>
        <section className={styles.request} aria-labelledby="request-title">
          <span className={styles.requestIcon}>
            <FontAwesomeIcon icon={faFilePdf} />
          </span>
          <h2 id="request-title" className={styles.requestTitle}>
            Your message is ready
          </h2>
          <p className={styles.requestHint}>Choose how you want to send it. We fill it in for you, so you only need to tap send.</p>
          <blockquote className={styles.bubble}>{topic.note}</blockquote>
          {buttons}
        </section>
      </InfoPage>
    );
  }

  return (
    <InfoPage
      eyebrow="Contact"
      icon={faEnvelope}
      title="Contact us"
      intro="Questions about a listing, feedback, or want your business listed? Get in touch with the EpicMKT team."
    >
      {suggestion && <p className={styles.note}>Suggesting &ldquo;{suggestion.name}&rdquo;. Send it to us by email or WhatsApp and we will look into it.</p>}
      <div className={styles.layout}>
        {channels.length ? (
          <ul className={styles.cards} aria-label="Ways to reach us">
            {channels.map((channel) => (
              <li key={channel.key}>
                <a
                  className={styles.channel}
                  href={channel.href}
                  data-channel={channel.key}
                  {...(channel.external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                >
                  <span className={styles.channelIcon}>
                    <FontAwesomeIcon icon={channel.icon} />
                  </span>
                  <span className={styles.channelText}>
                    <span className={styles.channelTitle}>{channel.title}</span>
                    <span className={styles.channelValue}>{channel.label}</span>
                  </span>
                  <FontAwesomeIcon icon={faArrowRight} className={styles.channelArrow} aria-hidden="true" />
                </a>
              </li>
            ))}
          </ul>
        ) : (
          <p>Contact details are not available right now. Please check back soon.</p>
        )}

        <aside className={styles.help} aria-labelledby="contact-help">
          <h2 id="contact-help" className={styles.helpTitle}>
            Looking for something else?
          </h2>
          <p className={styles.helpText}>You may not need to write to us at all. These are the quickest ways to get where you are going.</p>
          <div className={styles.helpActions}>
            <Button as={Link} to={routes.apply} icon={faStore}>
              List your business
            </Button>
            <Button as={Link} to="/search" variant="secondary" icon={faMagnifyingGlass}>
              Browse all businesses
            </Button>
            <Button as={Link} to={routes.suggestBusiness} variant="secondary" icon={faLightbulb}>
              Suggest a business
            </Button>
          </div>
        </aside>
      </div>
    </InfoPage>
  );
}
