import { Atom, Braces, Workflow, Database, Boxes, Wind, Triangle } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { copy } from "./copy";
import { Reveal } from "./Reveal";
const stackIcons = [Atom, Braces, Workflow, Database, Boxes, Wind, Triangle];

export function ProjectSections() {
  return (
    <>
      <section className="landing-section landing-stack" aria-labelledby="landing-stack-title">
        <Reveal>
          <div className="landing-section-heading">
            <h2 id="landing-stack-title">{copy.stack.title}</h2>
            <p>{copy.stack.body}</p>
          </div>
          <ul className="landing-stack-badges">
            {copy.stack.items.map((name, i) => {
              const Icon = stackIcons[i]!;
              return (
                <li key={name}>
                  <Icon size={22} aria-hidden="true" />
                  {name}
                </li>
              );
            })}
          </ul>
        </Reveal>
      </section>
      <section className="landing-section" aria-labelledby="landing-roadmap-title">
        <Reveal>
          <div className="landing-section-heading">
            <h2 id="landing-roadmap-title">{copy.roadmap.title}</h2>
            <p>{copy.roadmap.body}</p>
          </div>
        </Reveal>
        <ol className="landing-roadmap">
          {copy.roadmap.items.map((item) => (
            <li key={item.title}>
              <Reveal>
                <span>{copy.roadmap.status}</span>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </Reveal>
            </li>
          ))}
        </ol>
      </section>
      <section className="landing-section landing-faq" aria-labelledby="landing-faq-title">
        <Reveal>
          <h2 id="landing-faq-title">{copy.faq.title}</h2>
        </Reveal>
        <Reveal>
          <Accordion type="single" collapsible className="landing-accordion">
            {copy.faq.items.map((item, index) => (
              <AccordionItem value={`faq-${index}`} key={item.question}>
                <AccordionTrigger>{item.question}</AccordionTrigger>
                <AccordionContent>{item.answer}</AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </Reveal>
      </section>
    </>
  );
}
