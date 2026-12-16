import { DoorOpen, Users, SlidersHorizontal } from "lucide-react";
import { copy } from "./copy";
import { Reveal } from "./Reveal";
import { MiniSkyline } from "./MiniSkyline";
const stepIcons = [DoorOpen, Users, SlidersHorizontal];

export function OverviewSections() {
  return (
    <>
      <section className="landing-section" aria-labelledby="landing-problem-title">
        <Reveal>
          <div className="landing-section-heading">
            <h2 id="landing-problem-title">{copy.problem.title}</h2>
            <p>{copy.problem.body}</p>
          </div>
        </Reveal>
        <div className="landing-comparison">
          <Reveal className="landing-comparison-table">
            <h3>{copy.problem.before}</h3>
            <div className="landing-table-scroll">
              <table>
                <thead>
                  <tr>
                    {copy.problem.headings.map((heading) => (
                      <th key={heading} scope="col">
                        {heading}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {copy.problem.rows.map((row) => (
                    <tr key={row[0]}>
                      {row.map((cell) => (
                        <td key={cell}>{cell}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p>{copy.problem.beforeNote}</p>
          </Reveal>
          <Reveal className="landing-comparison-city">
            <h3>{copy.problem.after}</h3>
            <MiniSkyline />
            <p>{copy.problem.afterNote}</p>
          </Reveal>
        </div>
      </section>
      <section className="landing-section landing-how" aria-labelledby="landing-how-title">
        <Reveal>
          <h2 id="landing-how-title">{copy.how.title}</h2>
        </Reveal>
        <ol className="landing-steps">
          {copy.how.steps.map((step, index) => {
            const Icon = stepIcons[index]!;
            return (
              <li key={step.title}>
                <Reveal>
                  <span className="landing-step-number">{index + 1}</span>
                  <Icon className="landing-step-icon" size={26} aria-hidden="true" />
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </Reveal>
              </li>
            );
          })}
        </ol>
      </section>
    </>
  );
}
