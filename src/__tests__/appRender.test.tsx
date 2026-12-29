import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { AppDataProvider } from "../context/AppDataContext";
import { ThemeProvider } from "../context/ThemeContext";
import { AppRoutes } from "../App";

afterEach(() => {
  cleanup();
  localStorage.clear();
});

beforeEach(() => {
  localStorage.clear();
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      const s = String(url);
      if (s.includes("contests.json")) {
        return new Response(
          JSON.stringify([
            {
              id: "abc350",
              start_epoch_second: 1713614400,
              duration_second: 6000,
              title: "AtCoder Beginner Contest 350",
              rate_change: " ~ 1999",
            },
          ]),
          { status: 200 },
        );
      }
      if (s.includes("merged-problems.json")) {
        return new Response(
          JSON.stringify([
            {
              id: "abc350_a",
              contest_id: "abc350",
              problem_index: "A",
              name: "Past ABCs",
              title: "A. Past ABCs",
              shortest_submission_id: null,
              shortest_contest_id: null,
              shortest_user_id: null,
              fastest_submission_id: null,
              fastest_contest_id: null,
              fastest_user_id: null,
              first_submission_id: null,
              first_contest_id: null,
              first_user_id: null,
              source_code_length: null,
              execution_time: null,
              point: 100,
              solver_count: 9000,
            },
          ]),
          { status: 200 },
        );
      }
      if (s.includes("contest-problem.json")) {
        return new Response(
          JSON.stringify([{ contest_id: "abc350", problem_id: "abc350_a", problem_index: "A" }]),
          { status: 200 },
        );
      }
      if (s.includes("problem-models.json")) {
        return new Response(JSON.stringify({ abc350_a: { difficulty: -500 } }), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    }),
  );
});

describe("ACTracker UI smoke tests", () => {
  it("renders Home dashboard and navigation links", async () => {
    render(
      <ThemeProvider>
        <AppDataProvider>
          <MemoryRouter initialEntries={["/"]}>
            <AppRoutes />
          </MemoryRouter>
        </AppDataProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Home" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Contests" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Problems" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Stats" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Lists" })).toBeTruthy();
  });

  it("renders Contests matrix page with fetched ABC problem and Date toggle button", async () => {
    render(
      <ThemeProvider>
        <AppDataProvider>
          <MemoryRouter initialEntries={["/contests"]}>
            <AppRoutes />
          </MemoryRouter>
        </AppDataProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("link", { name: /A\. Past ABCs/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Date" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Rated contests" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Practice contests" })).toBeTruthy();
    expect(screen.getByRole("group", { name: "Archive contests" })).toBeTruthy();
  });

  it("renders C1 and C2 problems inside the same C column without extra columns", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        const s = String(url);
        if (s.includes("contests.json")) {
          return new Response(
            JSON.stringify([
              {
                id: "arc900",
                start_epoch_second: 1713614400,
                duration_second: 6000,
                title: "AtCoder Regular Contest 900",
                rate_change: " ~ 2799",
              },
            ]),
            { status: 200 },
          );
        }
        if (s.includes("merged-problems.json")) {
          return new Response(
            JSON.stringify([
              {
                id: "arc900_c1",
                contest_id: "arc900",
                problem_index: "C1",
                name: "Part One",
                title: "C1. Part One",
                shortest_submission_id: null,
                shortest_contest_id: null,
                shortest_user_id: null,
                fastest_submission_id: null,
                fastest_contest_id: null,
                fastest_user_id: null,
                first_submission_id: null,
                first_contest_id: null,
                first_user_id: null,
                source_code_length: null,
                execution_time: null,
                point: 300,
                solver_count: 500,
              },
              {
                id: "arc900_c2",
                contest_id: "arc900",
                problem_index: "C2",
                name: "Part Two",
                title: "C2. Part Two",
                shortest_submission_id: null,
                shortest_contest_id: null,
                shortest_user_id: null,
                fastest_submission_id: null,
                fastest_contest_id: null,
                fastest_user_id: null,
                first_submission_id: null,
                first_contest_id: null,
                first_user_id: null,
                source_code_length: null,
                execution_time: null,
                point: 500,
                solver_count: 200,
              },
            ]),
            { status: 200 },
          );
        }
        if (s.includes("contest-problem.json")) {
          return new Response(
            JSON.stringify([
              { contest_id: "arc900", problem_id: "arc900_c1", problem_index: "C1" },
              { contest_id: "arc900", problem_id: "arc900_c2", problem_index: "C2" },
            ]),
            { status: 200 },
          );
        }
        if (s.includes("problem-models.json")) {
          return new Response(JSON.stringify({}), { status: 200 });
        }
        return new Response(JSON.stringify([]), { status: 200 });
      }),
    );

    localStorage.setItem(
      "ac-tracker:contest-filter",
      JSON.stringify({ selectedCategories: ["ARC"] }),
    );

    render(
      <ThemeProvider>
        <AppDataProvider>
          <MemoryRouter initialEntries={["/contests"]}>
            <AppRoutes />
          </MemoryRouter>
        </AppDataProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("link", { name: /C1\. Part One/i })).toBeTruthy();
    expect(screen.getByRole("link", { name: /C2\. Part Two/i })).toBeTruthy();
    expect(screen.getByRole("columnheader", { name: "C" })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: "C1" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "C2" })).toBeNull();

    const matrixTable = document.querySelector(".matrix-table") as HTMLElement | null;
    expect(matrixTable?.style.getPropertyValue("--matrix-cols")).toBe("1");
    expect(document.querySelectorAll("td.col-problem.is-split")).toHaveLength(1);

    localStorage.removeItem("ac-tracker:contest-filter");
  });

  it("renders Problems browser styled like atcoder-filter with difficulty, date toggle, and solver count", async () => {
    render(
      <ThemeProvider>
        <AppDataProvider>
          <MemoryRouter initialEntries={["/problems"]}>
            <AppRoutes />
          </MemoryRouter>
        </AppDataProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("link", { name: "Past ABCs" })).toBeTruthy();
    expect(screen.getByText("9,000")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Hide Date/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Hide Diff/i })).toBeTruthy();
    expect(screen.getByRole("button", { name: /Bookmarked Only/i })).toBeTruthy();

    // Accordion expand/collapse + Collapse all / Expand all
    const filterRangesBtn = screen.getByRole("button", { name: /Filter Problems/i });
    expect(filterRangesBtn.getAttribute("aria-expanded")).toBe("true");
    fireEvent.click(filterRangesBtn);
    expect(filterRangesBtn.getAttribute("aria-expanded")).toBe("false");

    const expandAllBtn = screen.getByRole("button", { name: /Expand all/i });
    fireEvent.click(expandAllBtn);
    expect(filterRangesBtn.getAttribute("aria-expanded")).toBe("true");
    const collapseAllBtn = screen.getByRole("button", { name: /Collapse all/i });
    fireEvent.click(collapseAllBtn);
    expect(filterRangesBtn.getAttribute("aria-expanded")).toBe("false");
  });

  it("renders Local Practice Lists page empty state", async () => {
    render(
      <ThemeProvider>
        <AppDataProvider>
          <MemoryRouter initialEntries={["/lists"]}>
            <AppRoutes />
          </MemoryRouter>
        </AppDataProvider>
      </ThemeProvider>,
    );

    expect(await screen.findByRole("heading", { name: "Practice Lists" })).toBeTruthy();
    expect(screen.getByRole("button", { name: /New List/i })).toBeTruthy();
  });
});
