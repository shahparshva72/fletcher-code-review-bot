import { ProbotOctokit } from "probot";

/** Concrete instance type of Probot's Octokit, including REST + paginate. */
export type AppOctokit = InstanceType<typeof ProbotOctokit>;
