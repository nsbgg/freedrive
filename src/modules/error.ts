import { readFile, readFileSync } from "fs";
import * as helper from "./helper.js";
import path from "path";
import { fileURLToPath } from "url";
import express from "express";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const __root = path.join(__dirname, "../../");

const errorPagePath = path.join(__root, "public", "error", "index.html");
export const errorPageTemplatePromise = readFileSync(errorPagePath, "utf8");

export type HttpError = Error & {
  status?: number;
};

export type ErrorPagePayload = {
  status: number;
  title: string;
  headline: string;
  message: string;
  hint: string;
  path: string;
};

export function escapeInlineJson(value: string): string {
  return value
    .replace(/&/g, "\\u0026")
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e");
}

export function buildErrorPagePayload(
  status: number,
  requestPath: string,
  detail?: string,
): ErrorPagePayload {
  const definitions: Record<
    number,
    Omit<ErrorPagePayload, "status" | "path">
  > = {
    400: {
      title: "400 - Bad Request",
      headline: "Anfrage unvollstaendig",
      message:
        "Die Anfrage konnte nicht verarbeitet werden, weil Angaben fehlen oder ungueltig sind.",
      hint: "Pruefe Eingaben, Parameter und die aufgerufene URL.",
    },
    401: {
      title: "401 - Unauthorized",
      headline: "Authentifizierung erforderlich",
      message:
        "Fuer diese Ressource fehlen gueltige Zugangsdaten oder die Sitzung ist abgelaufen.",
      hint: "Melde dich erneut an oder uebermittle gueltige Zugangsdaten.",
    },
    403: {
      title: "403 - Forbidden",
      headline: "Zugriff blockiert",
      message:
        "Die Anfrage wurde verstanden, aber der Zugriff auf diese Ressource ist nicht erlaubt.",
      hint: "Pruefe Berechtigungen, Header oder erlaubte Herkunftsdomains.",
    },
    404: {
      title: "404 - Not Found",
      headline: "Route nicht gefunden",
      message:
        "Die angeforderte Seite oder Ressource existiert hier nicht oder wurde verschoben.",
      hint: "Kontrolliere die URL oder gehe zur Startseite zurueck.",
    },
    500: {
      title: "500 - Internal Server Error",
      headline: "Interner Serverfehler",
      message: "Auf dem Server ist ein unerwarteter Fehler aufgetreten.",
      hint: "Lade die Seite erneut. Falls der Fehler bleibt, pruefe die Server-Logs.",
    },
    502: {
      title: "502 - Bad Gateway",
      headline: "Upstream nicht erreichbar",
      message:
        "Der Server hat vom angebundenen Dienst keine gueltige Antwort erhalten.",
      hint: "Pruefe die Ziel-API, Netzwerkzugriff und vorgeschaltete Dienste.",
    },
    503: {
      title: "503 - Service Unavailable",
      headline: "Dienst voruebergehend nicht verfuegbar",
      message:
        "Die Ressource ist aktuell nicht verfuegbar, meist wegen Wartung oder Ueberlastung.",
      hint: "Warte kurz und versuche es danach erneut.",
    },
  };

  const fallback = definitions[500];
  const definition = definitions[status] ?? {
    title: `${status} - HTTP Error`,
    headline: `HTTP ${status}`,
    message: "Die Anfrage konnte nicht erfolgreich abgeschlossen werden.",
    hint: "Pruefe den Request und die Server-Konfiguration.",
  };

  return {
    status,
    path: requestPath,
    title: definition.title,
    headline: detail?.trim() || definition.headline || fallback.headline,
    message: definition.message,
    hint: definition.hint,
  };
}

export async function sendErrorPage(
  req: express.Request,
  res: express.Response,
  status: number,
  detail?: string,
): Promise<void> {
  try {
    const template = await errorPageTemplatePromise;
    const payload = buildErrorPagePayload(
      status,
      req.originalUrl,
      detail,
    );
    const inlineJson = escapeInlineJson(JSON.stringify(payload));

    res
      .status(status)
      .type("html")
      .send(template.replace("__ERROR_PAGE_DATA__", inlineJson));
  } catch (error) {
    helper.nodeLog(
      `Error page render failed: ${String(error)}\n`,
      helper.colors.fg.red,
    );
    res
      .status(status)
      .type("txt")
      .send(`${status} ${detail || "Error"}`);
  }
}