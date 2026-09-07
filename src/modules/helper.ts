import { readFileSync, writeFileSync } from "fs";
import bcrypt from "bcrypt";
import pather from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = pather.dirname(__filename);
const __root = pather.join(__dirname, "../../");

//  MARK: Log
export const colors = {
  reset: "\x1b[0m",
  bright: "\x1b[1m",
  dim: "\x1b[2m",
  underscore: "\x1b[4m",
  blink: "\x1b[5m",
  reverse: "\x1b[7m",
  hidden: "\x1b[8m",

  fg: {
    black: "\x1b[30m",
    red: "\x1b[31m",
    green: "\x1b[32m",
    yellow: "\x1b[33m",
    blue: "\x1b[34m",
    magenta: "\x1b[35m",
    cyan: "\x1b[36m",
    white: "\x1b[37m",
    gray: "\x1b[90m",
    crimson: "\x1b[38m",
  },
  bg: {
    black: "\x1b[40m",
    red: "\x1b[41m",
    green: "\x1b[42m",
    yellow: "\x1b[43m",
    blue: "\x1b[44m",
    magenta: "\x1b[45m",
    cyan: "\x1b[46m",
    white: "\x1b[47m",
    gray: "\x1b[100m",
    crimson: "\x1b[48m",
  },
};

function projectFilePath(configuredPath: string | undefined, fallback: string): string {
  const relativePath = (configuredPath || fallback).trim().replace(/^[/\\]+/, "");
  return pather.join(__root, relativePath);
}

const logFilePath = projectFilePath(process.env.LOG_FILE_PATH, "log/server.log");
const urlLogFilePath = projectFilePath(process.env.URL_LOG_FILE_PATH, "log/url.log");

const colorize = (output: string, color = colors.fg.gray) => {
  return [color, output, "\x1b[0m"].join("");
};

const writeLine = (str: string, color: string) => {
  process.stdout.write(colorize(str, color));
};

const logConsoleToFile = (str: string) => {
  const jsonLog = read(logFilePath).toString();
  let logs = jsonLog + "\n" + timestamp() + ": " + str;
  jsonLog == "" ? (logs = timestamp() + ": " + str) : null;
  write(logFilePath, logs);
};

export const nodeLog = (str: string, color: string) => {
  logConsoleToFile(str);
  process.stdout.write(colorize(str, color));
  //   const width = process.stdout.columns;
  //   const smallWidth = width - 4;
  //   if (str.length < smallWidth) return writeLine(str, color);
  //   const chunks: string[] = [];
  //   for (let i = 0; i < str.length; i += smallWidth) {
  //     chunks.push(str.substring(i, i + smallWidth));
  //   }
  //   for (const chunk of chunks) writeLine(chunk, color);
};

interface UrlLogEntry {
  timestamp: string;
  path: string;
  session: string;
  ipv6: string;
  port: number;
}

export const logUrlToFile = async (
  arr: [string, { address: string; port: number }, string],
) => {
  // const jsonLog: UrlLogEntry[] = JSON.parse(
  //   readFileSync(urlLogFilePath).toString()
  // );
  const jsonLog = await read(urlLogFilePath);
  const arrTime = timestamp();
  const arrPath = arr[0];
  const arrAddress = arr[1].address;
  const arrPort = arr[1].port;
  const arrSession = arr[2];

  const newEntry: UrlLogEntry = {
    timestamp: arrTime,
    path: arrPath,
    session: arrSession,
    ipv6: arrAddress,
    port: arrPort,
  };

  jsonLog.push(newEntry);
  // return writeFileSync(urlLogFilePath, JSON.stringify(jsonLog));
  return write(urlLogFilePath, jsonLog);
};

// MARK: time
export class Time {
  time: number;
  constructor() {
    this.time = performance.now();
  }
  end() {
    return (performance.now() - this.time).toFixed(3) + "ms"; // round number to lower decimal precision, like console.time()
  }
}

export const timestamp = () => {
  const t = new Date();
  const yyyy = t.getFullYear();
  const mm = String(t.getMonth() + 1).padStart(2, "0");
  const dd = String(t.getDate()).padStart(2, "0");
  const hh = String(t.getHours()).padStart(2, "0");
  const min = String(t.getMinutes()).padStart(2, "0");
  const ss = String(t.getSeconds()).padStart(2, "0");
  const nnn = String(t.getMilliseconds()).padStart(3, "0");
  return `${yyyy}.${mm}.${dd}_${hh}:${min}:${ss}.${nnn}`;
};

export const date = () => {
  let t = new Date().toISOString();
  const dateObj = new Date(t);
  const pad = (num: number) => num.toString().padStart(2, "0");
  const formattedDate = `${pad(dateObj.getHours())}:${pad(
    dateObj.getMinutes(),
  )}:${pad(dateObj.getSeconds())} ${pad(dateObj.getDate())}.${pad(
    dateObj.getMonth() + 1,
  )}.${dateObj.getFullYear()}`;
  t = formattedDate;
  return t;
};

export function checkTimestamp(
  oldTime: string,
  newTime: string,
  minutes: number,
) {
  // return true if newTime is within minutes of oldTime
  oldTime = oldTime.replace(/\D/g, "");
  newTime = newTime.replace(/\D/g, "");
  let diff = parseInt(newTime) - parseInt(oldTime);
  diff = diff / 100000;
  if (diff > minutes) return false;
  return true;
}

// MARK: string
export async function hash(content: string) {
  const time = new Time();
  const salt = await bcrypt.genSalt(14);
  content = await bcrypt.hash(content, salt);
  nodeLog(`hash: ${time.end()}`, colors.fg.gray);
  return content;
}

export async function compareHash(plainContent: string, hashContent: string) {
  const time = new Time();
  const result = await bcrypt.compare(plainContent, hashContent);
  nodeLog(`compareHash: ${time.end()}`, colors.fg.gray);
  return result;
}

const characters =
  "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

export function generateString(length: number) {
  let result = "";
  const charactersLength = characters.length;
  for (let i = 0; i < length; i++) {
    result += characters.charAt(Math.floor(Math.random() * charactersLength));
  }
  return result;
}

export function removeAll(str: string, remove: string) {
  while (str.includes(remove)) str = str.replace(remove, "");
  return str;
}

export function replaceAll(str: string, remove: string, replace: string) {
  while (str.includes(remove)) str = str.replace(remove, replace);
  return str;
}

// MARK: W/R
// Write / Read
function resolvePath(targetPath: string) {
  return pather.isAbsolute(targetPath)
    ? targetPath
    : pather.join(__root, targetPath);
}

export function write(path: string, data: any) {
  const dirpath = resolvePath(path);
  return writeFileSync(dirpath, JSON.stringify(data));
}

export async function read(path: string) {
  const dirpath = resolvePath(path);
  let stream;
  try {
    stream = readFileSync(dirpath);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return "";
    throw error;
  }
  const data = stream.toString();

  let result: any = null;
  try {
    result = JSON.parse(data);
  } catch (e) {
    // console.log(e);
  }
  return result ?? data;
}
