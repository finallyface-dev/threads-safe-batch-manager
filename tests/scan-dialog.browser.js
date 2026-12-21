'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const source = fs.readFileSync(new URL('../threads-safe-batch-manager.user.js', `file://${__dirname}/`), 'utf8');
let browser;

test.before(async () => {
  browser = await chromium.launch({ headless: true, executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE });
});
test.after(async () => { await browser?.close(); });

// Run the shipped script through its panel. Every website request, including
// navigation to a selected account, is answered with this local fixture.
async function setup(t, mode = 'removeFollowers') {
  const context = await browser.newContext();
  t.after(() => context.close());
  const page = await context.newPage();
  await context.route('**/*', route => route.fulfill({ contentType: 'text/html', body: `
    <nav><a href="/@owner" aria-label="Profile">Owner</a></nav>
    <section role="region"><h1>Owner</h1><a href="/@owner/replies">Replies</a>
    <button>Edit profile</button><button id="open">10 followers</button></section>
    <template id="list"><section role="dialog">
      <button role="tab" aria-selected="true">Followers</button><button role="tab" aria-selected="false">Following</button>
      <div id="rows" style="height:128px;overflow-y:auto"><div class="row" style="height:45px">
        <a href="/@alice">alice</a><button>Following</button></div><div style="height:370px"></div></div>
    </section></template>` }));
  await page.goto('https://www.threads.com/@owner');
  await page.evaluate(() => {
    document.querySelector('#open').onclick = () => {
      document.body.append(document.querySelector('#list').content.cloneNode(true));
      const [followers, following] = document.querySelectorAll('[role=tab]');
      following.onclick = () => {
        followers.setAttribute('aria-selected', 'false');
        following.setAttribute('aria-selected', 'true');
      };
    };
    window.replaceList = () => {
      const old = document.querySelector('[role=dialog]');
      const other = old.cloneNode(true);
      const link = other.querySelector('.row a');
      link.href = '/@bob';
      link.textContent = 'bob';
      old.replaceWith(other);
      other.querySelector('#rows').scrollTop = 55;
    };
    window.promptCount = 0;
    window.prompt = () => { window.promptCount += 1; return null; };
  });
  await page.addScriptTag({ content: source });
  await page.locator('.mode-select').selectOption(mode);
  return page;
}

async function scan(page, limit) {
  await page.locator('.limit-input').fill(String(limit));
  await page.locator('.scan').click();
}

async function scanned(page) {
  await page.getByRole('button', { name: '掃描並預覽', exact: true }).waitFor();
}

async function previewAccounts(t, handles = ['alice', 'bob'], mode = 'removeFollowers') {
  const page = await setup(t, mode);
  await page.locator('#list').evaluate((template, accounts) => {
    const alice = template.content.querySelector('.row');
    for (const handle of accounts) {
      const row = alice.cloneNode(true);
      row.querySelector('a').href = '/@' + handle;
      row.querySelector('a').textContent = handle;
      alice.before(row);
    }
    alice.remove();
  }, handles);
  await scan(page, handles.length);
  await scanned(page);
  assert.deepEqual(await page.locator('.preview label').allTextContents(), handles.map(handle => '@' + handle));
  return page;
}

test('rejects a replacement while waiting for the first account', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    document.querySelector('#open').addEventListener('click', () => document.querySelector('.row a').removeAttribute('href'));
  });
  await scan(page, 1);
  await page.evaluate(() => window.replaceList());
  await scanned(page);
  assert.equal(await page.locator('.start').isEnabled(), false);
  assert.match(await page.locator('.status').innerText(), /重新掃描/);
});

test('rejects a replacement during the switch to the following tab', async t => {
  const page = await setup(t, 'unfollow');
  await page.evaluate(() => {
    document.addEventListener('click', event => {
      if (event.target.matches('[role=tab]')) window.replaceList();
    });
  });
  await scan(page, 1);
  await scanned(page);
  assert.equal(await page.locator('.start').isEnabled(), false);
  assert.match(await page.locator('.status').innerText(), /重新掃描/);
});

test('waits for a delayed tab selection in the newly opened list', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    document.querySelector('#open').addEventListener('click', () => {
      const followers = document.querySelector('[role=tab]');
      followers.removeAttribute('aria-selected');
      followers.onclick = () => { window.clickedEarly = true; };
    });
  });
  await scan(page, 1);
  await page.locator('[role=tab]').first().evaluate(tab => tab.setAttribute('aria-selected', 'true'));
  await scanned(page);
  assert.equal(await page.evaluate(() => Boolean(window.clickedEarly)), false);
  assert.deepEqual(await page.locator('.preview label').allTextContents(), ['@alice']);
});

test('does not click either of two visible Following tabs', async t => {
  const page = await setup(t, 'unfollow');
  await page.evaluate(() => {
    window.tabClicks = 0;
    document.querySelector('#open').addEventListener('click', () => {
      const following = document.querySelector('[role=tab][aria-selected=false]');
      following.after(following.cloneNode(true));
      document.querySelector('[role=dialog]').addEventListener('click', event => {
        if (event.target.matches('[role=tab]')) window.tabClicks += 1;
      });
    });
  });
  await scan(page, 1);
  await page.getByRole('button', { name: '掃描並預覽', exact: true }).waitFor({ timeout: 3000 });
  assert.equal(await page.evaluate(() => window.tabClicks), 0);
  assert.equal(await page.locator('.start').isEnabled(), false);
  assert.match(await page.locator('.status').innerText(), /重新掃描/);
});

test('ignores a stale hidden tab, a hidden label and a tab from a nested dialog', async t => {
  const page = await setup(t);
  await page.evaluate(() => {
    document.querySelector('#open').addEventListener('click', () => {
      const followers = document.querySelector('[role=tab]');
      followers.insertAdjacentHTML('beforebegin', `
        <button role="tab" aria-selected="true" hidden>Following</button>
        <section role="dialog"><button role="tab" aria-selected="true">Following</button>
          <div style="height:45px"><a href="/@decoy">decoy</a><button>Following</button></div>
        </section>`);
      followers.insertAdjacentHTML('beforeend', '<span aria-label="Following" hidden>Following</span>');
      document.querySelector('#rows').insertAdjacentHTML('afterbegin', `
        <div style="height:45px"><a href="/@unrelated">unrelated</a>
          <section role="dialog"><button>Following</button></section>
        </div>`);
    });
  });
  await scan(page, 1);
  await scanned(page);
  assert.deepEqual(await page.locator('.preview label').allTextContents(), ['@alice']);
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => window.promptCount), 1);
});

for (const staleSelection of [false, true]) {
  const scenario = staleSelection ? 'a stale hidden selection' : 'two visible selected tabs';
  test('rejects ' + scenario + ' before opening the prompt', async t => {
    const page = await setup(t);
    await scan(page, 1);
    await scanned(page);
    await page.evaluate(stale => {
      const [followers, following] = document.querySelectorAll('[role=tab]');
      if (stale) {
        const hidden = followers.cloneNode(true);
        hidden.hidden = true;
        followers.before(hidden);
        followers.setAttribute('aria-selected', 'false');
      }
      following.setAttribute('aria-selected', 'true');
    }, staleSelection);
    await page.locator('.start').click();
    assert.equal(await page.evaluate(() => window.promptCount), 0);
    assert.equal(await page.locator('.preview input').count(), 0);
    assert.equal(await page.locator('.start').isEnabled(), false);
    assert.match(await page.locator('.status').innerText(), /重新掃描/);
  });
}

test('a conflicting tab label at final confirmation prevents starting the batch', async t => {
  const page = await setup(t);
  await scan(page, 1);
  await scanned(page);
  await page.evaluate(() => {
    window.prompt = () => '移除粉絲';
    window.confirm = () => {
      document.querySelector('[role=tab][aria-selected=true]').setAttribute('aria-label', 'Following');
      return true;
    };
  });
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(new URL(page.url()).pathname, '/@owner');
  assert.equal(await page.locator('.start').isEnabled(), false);
  assert.match(await page.locator('.status').innerText(), /重新掃描/);
});

test('changing the dialog during scrolling discards partial results and preserves the replacement scroll position', async t => {
  const page = await setup(t);
  await scan(page, 2);
  await page.waitForFunction(() => document.querySelector('#rows')?.scrollTop > 0);
  await page.evaluate(() => window.replaceList());
  await scanned(page);
  assert.equal(await page.locator('.start').isEnabled(), false);
  assert.equal(await page.locator('.preview input').count(), 0);
  assert.equal(await page.locator('#rows').evaluate(el => el.scrollTop), 55);
});

for (const mode of ['removeFollowers', 'unfollow']) {
  test(`${mode} rejects a reopened list before confirmation`, async t => {
    const page = await setup(t, mode);
    await scan(page, 1);
    await scanned(page);
    assert.equal(await page.locator('.start').isEnabled(), true);
    await page.evaluate(() => window.replaceList());
    await page.locator('.start').click();
    assert.equal(await page.evaluate(() => window.promptCount), 0);
    assert.equal(await page.locator('.start').isEnabled(), false);
  });
}

test('checks the list again after the final confirmation', async t => {
  const page = await setup(t);
  await scan(page, 1);
  await scanned(page);
  await page.evaluate(() => {
    window.prompt = () => '移除粉絲';
    window.confirm = () => { window.replaceList(); return true; };
  });
  await page.locator('.start').click();
  assert.equal(new URL(page.url()).pathname, '/@owner');
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(await page.locator('.start').isEnabled(), false);
});

test('rejects an account switch during confirmation with the original dialog still open', async t => {
  const page = await setup(t);
  await scan(page, 1);
  await scanned(page);
  await page.evaluate(() => {
    window.prompt = () => '移除粉絲';
    window.confirm = () => { document.querySelector('nav a').href = '/@other'; return true; };
  });
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(await page.locator('.start').isEnabled(), false);
  assert.match(await page.locator('.status').innerText(), /重新掃描/);
});

test('final confirmation lists accounts in order and shows the actual interval and total wait', async t => {
  const page = await previewAccounts(t);
  await page.evaluate(() => {
    window.prompt = () => '移除粉絲';
    window.confirm = message => { window.finalMessage = message; return false; };
  });
  await page.locator('.start').click();
  const message = await page.evaluate(() => window.finalMessage);
  assert.match(message, /@alice[\s\S]*@bob/);
  assert.match(message, /每筆間隔 10 秒/);
  assert.match(message, /共等待 10 秒/);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(new URL(page.url()).pathname, '/@owner');
});

test('unfollow shows three selected names and times all four selected accounts', async t => {
  const page = await previewAccounts(t, ['alice', 'bob', 'carol', 'dave', 'eve'], 'unfollow');
  await page.getByLabel('@bob', { exact: true }).uncheck();
  await page.locator('.delay-input').fill('30');
  assert.match(await page.locator('.preview p').innerText(), /共等待 1 分 30 秒/);
  await page.evaluate(() => {
    window.prompt = () => '取消追蹤';
    window.confirm = message => { window.finalMessage = message; return false; };
  });
  await page.locator('.start').click();
  const message = await page.evaluate(() => window.finalMessage);
  assert.match(message, /取消追蹤 4 筆/);
  assert.match(message, /前 3 筆為 @alice、@carol、@dave/);
  assert.doesNotMatch(message, /@bob|@eve/);
  assert.match(message, /每筆間隔 30 秒，預計共等待 1 分 30 秒/);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
});

test('a replacement interval field during confirmation invalidates the panel', async t => {
  const page = await previewAccounts(t);
  await page.locator('.delay-input').evaluate(input => {
    window.prompt = () => '移除粉絲';
    window.confirm = () => {
      const replacement = input.cloneNode(true);
      replacement.value = '30';
      input.replaceWith(replacement);
      return true;
    };
  });
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(new URL(page.url()).pathname, '/@owner');
  assert.match(await page.locator('.status').innerText(), /重新整理/);
});

test('a selection change during the typed prompt requires a new confirmation for the revised list', async t => {
  const page = await previewAccounts(t);
  await page.getByLabel('@alice', { exact: true }).evaluate(alice => {
    window.finalMessages = [];
    window.prompt = () => {
      window.promptCount += 1;
      if (window.promptCount === 1) alice.click();
      return '移除粉絲';
    };
    window.confirm = message => { window.finalMessages.push(message); return false; };
  });
  await page.locator('.start').click();
  assert.deepEqual(await page.evaluate(() => window.finalMessages), []);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
  assert.equal(await page.getByLabel('@alice', { exact: true }).isChecked(), false);
  assert.equal(await page.getByLabel('@bob', { exact: true }).isChecked(), true);
  assert.equal(await page.locator('.start').isEnabled(), true);
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => window.promptCount), 2);
  const messages = await page.evaluate(() => window.finalMessages);
  assert.equal(messages.length, 1);
  assert.match(messages[0], /@bob/);
  assert.doesNotMatch(messages[0], /@alice/);
});

test('a replacement checkbox with the same value cannot stand in for the scanned control', async t => {
  const page = await previewAccounts(t);
  await page.getByLabel('@alice', { exact: true }).evaluate(box => box.replaceWith(box.cloneNode(true)));
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => window.promptCount), 0);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
});

test('a checkbox change without a change event prevents a stale prompt', async t => {
  const page = await previewAccounts(t);
  await page.getByLabel('@alice', { exact: true }).evaluate(box => { box.checked = false; });
  await page.locator('.start').click();
  assert.equal(await page.evaluate(() => window.promptCount), 0);
  assert.equal(await page.evaluate(() => sessionStorage.length), 0);
});

for (const change of ['selected account', 'delay', 'batch limit']) {
  test(`changing the ${change} during final confirmation prevents handoff`, async t => {
    const page = await previewAccounts(t);
    await page.getByLabel('@bob', { exact: true }).uncheck();
    await page.locator('.body').evaluate((panel, field) => {
      window.prompt = () => '移除粉絲';
      window.confirm = () => {
        window.confirmed = true;
        if (field === 'selected account') {
          // Both clicks fire change events, leaving the same number selected.
          const [alice, bob] = panel.querySelectorAll('.preview input');
          alice.click();
          bob.click();
        } else if (field === 'delay') {
          panel.querySelector('.delay-input').value = '20';
        } else {
          panel.querySelector('.limit-input').value = '1';
        }
        return true;
      };
    }, change);
    await page.locator('.start').click();
    assert.equal(await page.evaluate(() => sessionStorage.length), 0);
    assert.equal(new URL(page.url()).pathname, '/@owner');
    assert.equal(await page.evaluate(() => window.confirmed), true);
  });
}

test('rows can load inside the same dialog and the confirmed selection starts a batch', async t => {
  const page = await setup(t);
  await scan(page, 2);
  await page.waitForFunction(() => document.querySelector('#rows')?.scrollTop > 0);
  await page.evaluate(() => {
    const row = document.querySelector('.row').cloneNode(true);
    row.querySelector('a').href = '/@bob';
    row.querySelector('a').textContent = 'bob';
    document.querySelector('#rows').prepend(row);
  });
  await scanned(page);
  assert.equal(await page.locator('.preview input').count(), 2);
  await page.getByLabel('@alice', { exact: true }).uncheck();
  await page.locator('.delay-input').fill('20');
  await page.evaluate(() => { window.prompt = () => '移除粉絲'; window.confirm = () => true; });
  await Promise.all([page.waitForURL('**/@bob'), page.locator('.start').click()]);
  const state = await page.evaluate(() => JSON.parse(sessionStorage.getItem('threads-safe-batch-manager.state.v1')));
  assert.deepEqual(state.queue, ['bob']);
  assert.equal(state.delayMs, 20000);
  assert.equal(state.status, 'handoff');
});
