import { Link } from "react-router-dom";
import {
  faArrowRight,
  faBagShopping,
  faBolt,
  faCamera,
  faCircleCheck,
  faCoins,
  faEnvelope,
  faGlobe,
  faHeart,
  faLightbulb,
  faLocationDot,
  faMagnifyingGlass,
  faPhone,
  faShieldHalved,
  faStore,
  faTag,
  faTableCells
} from "@fortawesome/free-solid-svg-icons";
import { Button } from "@epicmkt/ui";
import InfoPage from "../components/info/InfoPage.jsx";
import { Cta, CardGrid, InfoSection, Panel, Prose, Split, Steps } from "../components/info/InfoBlocks.jsx";
import { routes } from "../config/routes.js";
import { usePageTitle } from "../hooks/usePageTitle.js";

const features = [
  { icon: faMagnifyingGlass, title: "Search the way you think", text: "Look for a business, a product or a category. Results are grouped so you see the right shop or the right item first." },
  { icon: faCamera, title: "Search with a photo", text: "Took a picture of something you want? Upload it and we show the listed items that look most like it." },
  { icon: faPhone, title: "Reach them in one tap", text: "Every listing has Call, WhatsApp and Directions buttons, so you go from finding a business to talking to it straight away." },
  { icon: faTag, title: "Real products and prices", text: "Businesses show their items, prices, options and opening hours, so you know what to expect before you go or call." },
  { icon: faBolt, title: "Flash sales and offers", text: "See time-limited flash sales and standing offers from businesses near you, with the time left on each one." },
  { icon: faHeart, title: "Save what you like", text: "Keep a list of the businesses and items you want to come back to, on the device you are using." },
  { icon: faCoins, title: "Prices in KES or USD", text: "Switch the currency at the top of any page. Businesses price in KES or USD, and everything is converted for you at today's rate." },
  { icon: faLocationDot, title: "Found by where you are", text: "Set your location to sort by distance and filter to what is close. You choose whether to share it." }
];

const steps = [
  { title: "Search or browse", text: "Type what you need, search by photo, or browse the categories. Narrow things down by opening hours, deals, verified businesses and price." },
  { title: "Open a listing", text: "See the photos, the items and their prices, the opening hours and any offers. Check whether it is open right now." },
  { title: "Contact the business", text: "Call, message on WhatsApp or get directions. You agree the order, the price and the payment directly with the business." }
];

const trust = [
  { icon: faCircleCheck, title: "Verified", text: "A Verified badge means we checked the business's details. We look at every application before a listing goes live." },
  { icon: faStore, title: "Featured", text: "Featured businesses are on a Premium plan. They appear first in results, and the label tells you so." },
  { icon: faShieldHalved, title: "Open or closed, live", text: "Each listing shows whether the business is open right now, using its own opening hours and time zone." },
  { icon: faEnvelope, title: "Tell us when something is wrong", text: "Use Report a problem on any listing that is wrong or misleading. We review every report." }
];

export default function About() {
  usePageTitle("About");
  return (
    <InfoPage
      eyebrow="About EpicMKT"
      icon={faGlobe}
      title="Local businesses, found and reached in one tap."
      intro="EpicMKT is a worldwide directory of local businesses and what they sell. Shoppers find what they need nearby and contact the business directly. Businesses get a simple, fairly priced way to be found."
      actions={
        <>
          <Button as={Link} to="/search" icon={faMagnifyingGlass}>
            Find a business
          </Button>
          <Button as={Link} to={routes.apply} variant="secondary" icon={faStore}>
            List your business
          </Button>
        </>
      }
    >
      <InfoSection id="why" eyebrow="Why we built it" title="Good local businesses are hard to find online.">
        <Prose>
          <p>
            The barbershop around the corner, the water refill point, the chemist that stays open late, the agrovet two streets away: most of them
            are not on a big shopping site, and a map pin tells you very little. You end up asking around, scrolling social media, or going without.
          </p>
          <p>
            EpicMKT puts them in one place. Every business has its own page with its photos, items, prices and opening hours, and the three
            things you actually want to do: call, message on WhatsApp or get directions.
          </p>
          <p>
            It is built to be fast on any phone and any connection, to work in any country, and to be honest about who is who: what is
            verified, what is featured and what is closed.
          </p>
        </Prose>
      </InfoSection>

      <InfoSection id="for-everyone" eyebrow="Who it is for" title="Made for shoppers and for the businesses they look for.">
        <Split>
          <Panel
            title="For shoppers"
            text="Free to use, with nothing to sign up for."
            points={[
              "Search by name, product, category or photo",
              "See prices, options, opening hours and offers before you go",
              "Call, WhatsApp or get directions from the listing",
              "Agree the price and payment directly with the business"
            ]}
          >
            <Button as={Link} to="/search" icon={faMagnifyingGlass}>
              Browse all businesses
            </Button>
          </Panel>
          <Panel
            accent
            title="For businesses"
            text="One flat monthly fee. No commission, and every sale is yours."
            points={[
              "Applying is free, and you pay only after we approve you",
              "Your own page, with a short link and a QR code to share",
              "A dashboard showing views, calls, WhatsApp chats and direction requests",
              "Open to businesses in any country"
            ]}
          >
            <Button as={Link} to={routes.sell} variant="dark" iconRight={faArrowRight}>
              See how selling works
            </Button>
          </Panel>
        </Split>
      </InfoSection>

      <InfoSection id="how" eyebrow="How it works" title="Three steps from looking to talking." lead="EpicMKT connects you with the business. It does not take orders or handle payments, so you deal with the business directly.">
        <Steps items={steps} />
      </InfoSection>

      <InfoSection id="features" eyebrow="What you can do" title="Built around how people really shop locally.">
        <CardGrid items={features} />
      </InfoSection>

      <InfoSection id="trust" eyebrow="Trust and safety" title="You can tell what you are looking at." lead="We review every business that applies, and the labels you see are real, not decoration.">
        <CardGrid
          items={trust.map((t) => ({
            ...t,
            ...(t.title.startsWith("Tell us") ? { to: routes.reportProblem, cta: "Report a problem" } : {}),
            ...(t.title === "Verified" ? { to: routes.howItWorks, cta: "What the labels mean" } : {})
          }))}
        />
      </InfoSection>

      <InfoSection id="worldwide" eyebrow="Worldwide" title="Not tied to one town, or one country.">
        <Prose>
          <p>
            A business in any country can apply with any government ID or passport, and shoppers anywhere can browse. Each business is shown
            with its own opening hours in its own time zone, with phone numbers in the international format, and prices that you can view in
            KES or USD.
          </p>
          <p>
            We keep your data to what the service needs. How we handle it, and what you can ask us to change, is set out in the{" "}
            <Link to="/privacy">Privacy Policy</Link>, with the rules of using the site in the <Link to="/terms">Terms of Service</Link> and
            our use of cookies in the <Link to="/cookies">Cookie notice</Link>.
          </p>
        </Prose>
      </InfoSection>

      <InfoSection id="more" eyebrow="Keep exploring" title="Where to go next.">
        <CardGrid
          items={[
            { icon: faTableCells, title: "Browse by category", text: "Every kind of business, from barbershops to agrovets.", to: "/categories", cta: "See all categories" },
            { icon: faBagShopping, title: "Pricing for businesses", text: "Standard and Premium plans, one flat monthly fee.", to: routes.pricing, cta: "See pricing" },
            { icon: faCircleCheck, title: "Answers", text: "Quick answers for shoppers and for businesses.", to: routes.faq, cta: "Read the FAQs" }
          ]}
        />
      </InfoSection>

      <Cta title="Questions, ideas or a business we should list?" text="We read everything. Tell us what would make EpicMKT better where you are.">
        <Button as={Link} to={routes.contact} icon={faEnvelope}>
          Contact us
        </Button>
        <Button as={Link} to={routes.suggestBusiness} variant="secondary" icon={faLightbulb}>
          Suggest a business
        </Button>
      </Cta>
    </InfoPage>
  );
}
