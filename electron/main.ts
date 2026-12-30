import { app, BrowserWindow, ipcMain, screen } from 'electron';
import * as path from 'node:path';
import * as fs from 'node:fs/promises';

interface Poem {
    title: string;
    author: string;
    text: string;
    url: string;
}

interface CachedLibrary {
    poems: Poem[];
    refreshedAt: number;
}

const ARCHIVE_URL =
    'https://isha.sadhguru.org/en/wisdom/type/poem';

const CACHE_FILE = () =>
    path.join(app.getPath('userData'), 'poems-cache.json');

const CACHE_DURATION = 24 * 60 * 60 * 1000;
const MAX_LOAD_MORE = 100;
const MAX_POEMS = 500;

const delay = (ms: number) =>
    new Promise(resolve => setTimeout(resolve, ms));

let scraper: BrowserWindow | null = null;

function getScraper(): BrowserWindow {
    if (!scraper || scraper.isDestroyed()) {
        scraper = new BrowserWindow({
            show: false,
            webPreferences: {
                contextIsolation: true,
                nodeIntegration: false,
                sandbox: true
            }
        });
    }

    return scraper;
}

function validPoemUrl(url: string): boolean {
    try {
        const parsed = new URL(url);

        return (
            parsed.protocol === 'https:' &&
            parsed.hostname === 'isha.sadhguru.org' &&
            /^\/en\/wisdom\/poem\/[^/]+\/?$/.test(parsed.pathname)
        );
    } catch {
        return false;
    }
}

async function getCachedLibrary(): Promise<CachedLibrary | null> {
    try {
        const content = await fs.readFile(CACHE_FILE(), 'utf8');
        return JSON.parse(content) as CachedLibrary;
    } catch {
        return null;
    }
}

async function saveCache(poems: Poem[]): Promise<void> {
    const cache: CachedLibrary = {
        poems,
        refreshedAt: Date.now()
    };

    await fs.mkdir(path.dirname(CACHE_FILE()), {
        recursive: true
    });

    await fs.writeFile(
        CACHE_FILE(),
        JSON.stringify(cache, null, 2),
        'utf8'
    );
}

async function collectLinks(browser: BrowserWindow): Promise<string[]> {
    return await browser.webContents.executeJavaScript(`
        Array.from(document.querySelectorAll('a[href]'))
            .map(a => a.href)
            .filter(href => {
                try {
                    const pathname = new URL(href).pathname;

                    return (
                        pathname.startsWith('/en/wisdom/poem/') &&
                        pathname.split('/').filter(Boolean).length === 4
                    );
                } catch {
                    return false;
                }
            })
    `) as string[];
}

async function discoverPoemUrls(): Promise<string[]> {
    const browser = getScraper();

    console.log('Opening poetry archive...');

    await browser.loadURL(ARCHIVE_URL);
    await delay(1500);

    const urls = new Set<string>();

    for (let page = 0; page < MAX_LOAD_MORE; page++) {
        const links = await collectLinks(browser);

        links.forEach(url => {
            if (validPoemUrl(url)) {
                urls.add(url);
            }
        });

        console.log(`Discovered ${urls.size} poems`);

        if (urls.size >= MAX_POEMS) break;

        const clicked = await browser.webContents.executeJavaScript(`
            (() => {
                const elements = Array.from(
                    document.querySelectorAll(
                        'button, a, [role="button"], div, span'
                    )
                );

                const target = elements.find(el =>
                    el.children.length === 0 &&
                    /load more/i.test(el.textContent || '')
                );

                if (!target) return false;

                const clickable = target.closest(
                    'button, a, [role="button"]'
                ) || target;

                clickable.scrollIntoView({
                    block: 'center'
                });

                clickable.click();

                return true;
            })()
        `) as boolean;

        if (!clicked) {
            console.log('No more Load More control found.');
            break;
        }

        let newLinksFound = false;

        // Wait for newly loaded archive entries.
        for (let attempt = 0; attempt < 8; attempt++) {
            await delay(1000);

            const updatedLinks = await collectLinks(browser);

            for (const url of updatedLinks) {
                if (validPoemUrl(url) && !urls.has(url)) {
                    urls.add(url);
                    newLinksFound = true;
                }
            }

            if (newLinksFound) break;
        }

        if (!newLinksFound) {
            console.log('Archive did not load additional poems.');
            break;
        }
    }

    return Array.from(urls).slice(0, MAX_POEMS);
}



// FETCH INDIVIDUAL ......................................................................................
async function fetchIndividualPoem(url: string): Promise<Poem | null> {
    if (!validPoemUrl(url)) return null;

    try {
        const browser = getScraper();

        await browser.loadURL(url);
        await delay(1000);

        const result = await browser.webContents.executeJavaScript(`
            (() => {
                const cleanTitle = (value) =>
                    (value || '')
                        .replace(/\\s*[–—-]\\s*Poem\\s*$/i, '')
                        .replace(/\\s*[|].*$/, '')
                        .trim();

                const title =
                    cleanTitle(document.querySelector('h1')?.innerText) ||
                    cleanTitle(document.querySelector('h2')?.innerText) ||
                    cleanTitle(document.querySelector(
                        'meta[property="og:title"]'
                    )?.content) ||
                    cleanTitle(document.title);

                if (!title) {
                    return { error: 'Could not determine poem title' };
                }

                const lines = document.body.innerText
                    .split(/\\r?\\n/)
                    .map(line => line.trim());

                // Find the FIRST title occurrence.
                const titleIndex = lines.findIndex(
                    line => line.toLowerCase() === title.toLowerCase()
                );

                if (titleIndex === -1) {
                    return {
                        error: 'Title not found in page content',
                        pageTitle: title
                    };
                }

                // A signature is optional.
                let endIndex = -1;

                for (let i = titleIndex + 1; i < lines.length; i++) {
                    if (
                        /^Love\\s*&\\s*Grace[,]?$/i.test(lines[i]) ||
                        /^poem$/i.test(lines[i]) ||
                        /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\\s+\\d{1,2},\\s+\\d{4}$/i.test(lines[i]) ||
                        /^Related Tags$/i.test(lines[i])
                    ) {
                        endIndex = i;
                        break;
                    }
                }

                if (endIndex === -1) {
                    return {
                        error: 'Could not identify end of poem',
                        pageTitle: title
                    };
                }

                const text = lines
                    .slice(titleIndex + 1, endIndex)
                    .join('\\n')
                    .trim();

                if (!text) {
                    return {
                        error: 'Poem text is empty',
                        pageTitle: title
                    };
                }

                return {
                    title,
                    author: 'Sadhguru',
                    text
                };
            })()
        `) as {
            title?: string;
            author?: string;
            text?: string;
            error?: string;
            pageTitle?: string;
        };

        if (result.error || !result.title || !result.text) {
            console.error(
                `Extraction issue (${url}): ${result.error}`,
                result.pageTitle
            );
            return null;
        }

        return {
            title: result.title,
            author: result.author || 'Sadhguru',
            text: result.text,
            url
        };

    } catch (error) {
        console.error(`Poem extraction failed: ${url}`, error);
        return null;
    }
}




async function fetchAllPoems(): Promise<Poem[]> {
    try {
        const urls = await discoverPoemUrls();

        console.log(`Found ${urls.length} poem URLs.`);

        const poems: Poem[] = [];

        for (let i = 0; i < urls.length; i++) {
            console.log(`Fetching poem ${i + 1}/${urls.length}`);

            const poem = await fetchIndividualPoem(urls[i]);

            if (poem) {
                poems.push(poem);
            }

            await delay(350);
        }

        if (!poems.length) {
            throw new Error(
                'Poem URLs were found, but no poem content could be extracted.'
            );
        }

        console.log(`Successfully fetched ${poems.length} poems.`);

        return poems;

    } finally {
        if (scraper && !scraper.isDestroyed()) {
            scraper.close();
        }

        scraper = null;
    }
}

ipcMain.handle('poems:get-all', async () => {
    const cached = await getCachedLibrary();

    const cacheIsFresh =
        cached !== null &&
        cached.poems.length > 0 &&
        Date.now() - cached.refreshedAt < CACHE_DURATION;

    if (cacheIsFresh) {
        console.log('Using cached poetry collection.');

        return {
            poems: cached.poems,
            refreshedAt: cached.refreshedAt,
            fromCache: true
        };
    }

    try {
        const poems = await fetchAllPoems();

        await saveCache(poems);

        return {
            poems,
            refreshedAt: Date.now(),
            fromCache: false
        };

    } catch (error) {
        console.error('Poetry library error:', error);

        if (cached?.poems.length) {
            return {
                poems: cached.poems,
                refreshedAt: cached.refreshedAt,
                fromCache: true
            };
        }

        throw error;
    }
});

function createWindow() {
    const { workArea } = screen.getPrimaryDisplay();

    const width = 430;
    const height = 520;
    const margin = 16;

    const win = new BrowserWindow({
        width,
        height,

        // Position at the top-right of the desktop.
        x: workArea.x + workArea.width - width - margin,
        y: workArea.y + margin,

        frame: false,
        transparent: true,
        resizable: true,
        movable: false,

        // Do not keep the widget above other applications.
        alwaysOnTop: false,

        skipTaskbar: true,
        show: false,

        webPreferences: {
            preload: path.join(__dirname, 'preload.js'),
            contextIsolation: true,
            nodeIntegration: false,
            sandbox: true
        }
    });

    win.once('ready-to-show', () => {
        win.showInactive();
    });

    if (app.isPackaged) {
        win.loadFile(path.join(__dirname, '../dist/index.html'));
    } else {
        win.loadURL('http://127.0.0.1:5173');
    }
}

app.whenReady().then(createWindow);

app.on('window-all-closed', () => {
    app.quit();
});
