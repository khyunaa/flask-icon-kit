#!/usr/bin/env node
// flask-icon check <files...>        스타일 규칙 검사 (손으로 그린 아이콘도 가능). 하나라도 실패하면 exit 1
// flask-icon generate <keyword>      아이콘 생성 (ANTHROPIC_API_KEY 필요)
// flask-icon palette [--write]       refs/에서 팔레트를 다시 뽑아 보여주거나 spec에 기록
// 공통 옵션: --spec <path> 다른 스펙 파일 사용, --json 결과를 JSON으로

import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { loadKit, createAnthropicCompleter, ROOT } from '../src/index.js';

const HELP = `사용법
  flask-icon check <file.svg ...> [--json]
  flask-icon generate <키워드> [--out icon.svg] [--model 이름] [--json]
  flask-icon palette [--write]
옵션
  --spec <path>   기본값: 패키지의 spec/style.json`;

const { values: opt, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    json: { type: 'boolean', default: false },
    out: { type: 'string', short: 'o' },
    model: { type: 'string' },
    spec: { type: 'string' },
    write: { type: 'boolean', default: false },
    help: { type: 'boolean', short: 'h', default: false },
  },
});

const [cmd, ...args] = positionals;
const specPath = opt.spec ? path.resolve(opt.spec) : path.join(ROOT, 'spec/style.json');

async function main() {
  if (!cmd || opt.help) return console.log(HELP);
  const kit = await loadKit({ specPath });

  if (cmd === 'check') {
    if (!args.length) throw new Error('검사할 SVG 파일을 적어 주세요');
    const reports = [];
    for (const file of args) reports.push({ file, ...kit.check(await readFile(file, 'utf8')) });
    if (opt.json) console.log(JSON.stringify(reports, null, 2));
    else for (const r of reports) printReport(r.file, r);
    const failed = reports.filter((r) => !r.passed).length;
    if (!opt.json) console.log(`\n${reports.length}개 중 ${reports.length - failed}개 통과`);
    process.exitCode = failed ? 1 : 0;
    return;
  }

  if (cmd === 'generate') {
    const keyword = args.join(' ');
    const complete = createAnthropicCompleter({ model: opt.model || undefined });
    const result = await kit.generate(keyword, complete);
    if (opt.out) await writeFile(opt.out, result.svg + '\n');
    if (opt.json) console.log(JSON.stringify(result, null, 2));
    else {
      printReport(`${result.keyword} — ${result.metaphor || ''}`, { passed: result.passed, results: result.checks });
      console.log(`\n상태 ${result.status} · ${(result.durationMs / 1000).toFixed(1)}초 · 시도 ${result.attempts}회${opt.out ? ' · 저장 ' + opt.out : ''}`);
      if (!opt.out) console.log('\n' + result.svg);
    }
    process.exitCode = result.passed ? 0 : 1;
    return;
  }

  if (cmd === 'palette') {
    const colors = kit.derivePalette();
    const same = JSON.stringify(colors) === JSON.stringify(kit.spec.palette.colors);
    console.log(`레퍼런스 ${Object.keys(kit.refs).length}종에서 ${colors.length}색`);
    console.log(colors.join(' '));
    if (opt.write && !same) {
      const raw = JSON.parse(await readFile(specPath, 'utf8'));
      raw.palette.colors = colors;
      await writeFile(specPath, JSON.stringify(raw, null, 2) + '\n');
      console.log(`${specPath}에 기록했어요`);
    } else console.log(same ? '스펙과 같아요' : '스펙과 달라요. --write로 기록할 수 있어요');
    return;
  }

  throw new Error(`모르는 명령: ${cmd}\n${HELP}`);
}

function printReport(title, r) {
  console.log(`\n${r.passed ? '✓' : '✗'} ${title}`);
  for (const x of r.results) {
    const mark = x.ok ? '  ✓' : x.level === 'warn' ? '  !' : '  ✗';
    console.log(`${mark} ${x.label.padEnd(10)} ${x.detail}`);
  }
}

main().catch((e) => {
  console.error(`오류${e.code ? ` [${e.code}]` : ''}: ${e.message}`);
  process.exitCode = 2;
});
