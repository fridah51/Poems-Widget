import './style.css';

import {
    loadPoems,
    getDailyIndex,
    getRandomIndex
} from './services/poem.service';

const app = document.querySelector<HTMLDivElement>('#app')!;

app.innerHTML = `
    <div class="widget">

        <header class="header">
            <div>
                <div class="eyebrow">A MOMENT OF REFLECTION</div>
                <div class="brand">Poetry <span>&</span> Wisdom</div>
            </div>

            <div class="header-actions">
                <button id="list-btn" title="Browse poems">☷</button>
                <button id="close-btn" title="Close">×</button>
            </div>
        </header>

        <div class="divider"></div>

        <main class="content">

            <div class="daily-label">
                <span class="daily-dot"></span>
                TODAY'S POEM
            </div>

            <div id="loading" class="loading">
                Discovering poetry...
            </div>

            <section id="poem-display" hidden>
                <h1 id="poem-title"></h1>

                <div class="poem-body" id="poem-text"></div>

                <div class="poem-author" id="poem-author"></div>

                <a id="source-link"
                   class="source-link"
                   href="#"
                   target="_blank">
                   Read original poem ↗
                </a>
            </section>

            <section id="list-view" hidden>
                <div class="list-heading">
                    <span>POEM COLLECTION</span>
                    <span id="list-count"></span>
                </div>

                <div id="poem-list"></div>
            </section>

        </main>

        <footer class="footer">

            <div class="navigation">
                <button id="previous-btn" title="Previous poem">
                    ←
                </button>

                <span id="poem-counter">0 / 0</span>

                <button id="next-btn" title="Next poem">
                    →
                </button>

                <button id="shuffle-btn" title="Shuffle">
                    ⤨
                </button>
            </div>

            <div class="footer-caption">
                <span>WORDS TO LIVE BY</span>
                <span id="cache-status"></span>
            </div>

        </footer>

    </div>
`;

const $ = <T extends HTMLElement>(selector: string) =>
    document.querySelector<T>(selector)!;

const loading = $('#loading');
const display = $('#poem-display');
const listView = $('#list-view');

let poems: Poem[] = [];
let currentIndex = 0;
let showingList = false;

function displayPoem() {
    const poem = poems[currentIndex];

    if (!poem) return;

    $('#poem-title').textContent = poem.title;
    $('#poem-text').textContent = poem.text;
    $('#poem-author').textContent = `— ${poem.author}`;

    const sourceLink = $('#source-link') as HTMLAnchorElement;
    sourceLink.href = poem.url;

    $('#poem-counter').textContent =
        `${currentIndex + 1} / ${poems.length}`;

    display.hidden = false;
    listView.hidden = true;
    showingList = false;
}

function nextPoem() {
    if (!poems.length) return;

    currentIndex = (currentIndex + 1) % poems.length;
    displayPoem();
}

function previousPoem() {
    if (!poems.length) return;

    currentIndex =
        (currentIndex - 1 + poems.length) % poems.length;

    displayPoem();
}

function shufflePoem() {
    if (!poems.length) return;

    currentIndex = getRandomIndex(
        poems.length,
        currentIndex
    );

    displayPoem();
}

function showList() {
    showingList = true;

    display.hidden = true;
    listView.hidden = false;

    $('#list-count').textContent = `${poems.length} POEMS`;

    const container = $('#poem-list');
    container.innerHTML = '';

    poems.forEach((poem, index) => {
        const item = document.createElement('button');

        item.className =
            `poem-list-item ${index === currentIndex ? 'active' : ''}`;

        const title = document.createElement('span');
        title.textContent = poem.title;

        const number = document.createElement('span');
        number.textContent = String(index + 1).padStart(2, '0');

        item.append(title, number);

        item.addEventListener('click', () => {
            currentIndex = index;
            displayPoem();
        });

        container.appendChild(item);
    });
}

function toggleList() {
    if (showingList) {
        displayPoem();
    } else {
        showList();
    }
}

async function initialize() {
    try {
        const library = await loadPoems();

        poems = library.poems;

        if (!poems.length) {
            throw new Error('No poems found.');
        }

        currentIndex = getDailyIndex(poems.length);

        loading.hidden = true;

        displayPoem();

        $('#cache-status').textContent =
            library.fromCache ? 'CACHED' : 'UPDATED';

    } catch (error) {
        console.error('Poem loading error:', error);

        loading.textContent = error instanceof Error
            ? `Unable to load poems: ${error.message}`
            : `Unable to load poems: ${String(error)}`;
    }
}

// Navigation
$('#next-btn').addEventListener('click', nextPoem);

$('#previous-btn').addEventListener('click', previousPoem);

$('#shuffle-btn').addEventListener('click', shufflePoem);

$('#list-btn').addEventListener('click', toggleList);

// Close widget
$('#close-btn').addEventListener('click', () => {
    window.close();
});

initialize();