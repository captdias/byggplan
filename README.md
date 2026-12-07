# ByggPlan — Norsk Parametrisk Byggetegning

Parametrisk byggetegnings-, 3D-, kapp-liste- og kalkyleapp for småhus, boder og anneks etter norsk byggeskikk.

## Publisering til GitHub Pages

Prosjektet er ferdig konfigurert for statisk publisering via GitHub Actions (`.github/workflows/deploy-pages.yml`) og relative stier i `vite.config.ts`.

1. Last opp koden til et GitHub-repository (på grenen `main` eller `master`).
2. Gå til **Settings → Pages** i repositoryet på GitHub.
3. Under **Build and deployment → Source**, velg **GitHub Actions**.

Hver push til `main`/`master` vil deretter automatisk bygge og publisere nettstedet til `https://<brukernavn>.github.io/<repo-navn>/`.
