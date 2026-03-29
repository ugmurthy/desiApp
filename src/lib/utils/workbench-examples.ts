export interface WorkbenchExample {
  title: string;
  text: string;
}

export const WORKBENCH_EXAMPLES: WorkbenchExample[] = [
  {
    title: 'Self-Balancing Robot Implementation',
    text: 'Develop a PRD for the following: I want to build a balancing vertical pole on two wheels using 2 servos that will drive the wheels connected to nano 33 ble sense. I am looking for arduino sketch to be able to accomplish this.',
  },
  {
    title: 'create Pong arcade game',
    text: 'Look a pong arcade game implementation and develop a single file html file including retro styling of arcade games. ensure there is audio to ensure that the game is engaging. Use best practices of implementing games in html with js and css write it to pong.html and open it.',
  },
  {
    title: 'Feasibility Assessment of Martian colonisation by 2050',
    text: 'This task involves performing an in-depth, multi-faceted investigation into the feasibility of human colonization of Mars by the year 2050. The goal is to produce a detailed report assessing technological, economic, environmental, ethical, and logistical aspects, while developing a high-level strategy for achieving colonization. The investigation must draw from current scientific knowledge, ongoing projects (e.g., NASA, SpaceX, ESA initiatives), historical analogs, and forward-looking projections. The final output should include risk assessments, timelines, resource requirements, and potential mitigation strategies for challenges. This task is designed to be highly complex, requiring iterative research, data analysis, cross-disciplinary synthesis, and strategic planning, and can be decomposed into at least 30 sequential and parallel steps involving web searches, analysis, LLM-based inference, strategy creation, and more. Write the final report to nasa-report.md',
  },
  {
    title: 'Research Cloud Providers',
    text: 'Research the top 5 cloud providers and compare their pricing for compute, storage, and networking. Write a detailed report to cloud-comparison.md',
  },
  {
    title: 'Decode use of curl to install from github',
    text: 'Decode curl used to install from github. The command usually pipes a install.sh to sh. Explain the basics of building such script to install binary build using bun',
  },
  {
    title: 'Create onboarding email sequence',
    text: 'Design a 5-email onboarding sequence for new trial users with subject lines, goals, and a single CTA per email. Email the final result  to <some-email-id>',
  },
  {
    title: 'Create a RUST tutorial',
    text: 'Create a comprehensive tutorial to learn RUST. The tutorial is for a dev who has good knowlege of TypeScript, js, python, c lang. Ensure that the tutorial buuilds on an example that involves a webserver with a cli front end. the webserver is a backend for blogsite for content in markdown with front matter. Ensure you use best practices for development and architecture. Assume no knowledge of RUST. You may break the tutorial into chapters and write each chapter to file with the final output referencing the chapter.',
  },
  {
    title: 'Prepare release notes',
    text: 'Draft release notes from a list of merged PRs (see https://github.com/ugmurthy/desiagent/pulls?q=is%3Apr+is%3Amerged ). Group by user-facing impact, include migration notes, and call out any breaking changes.',
  },
];
