import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

const base = process.env.JUDGE0_BASE_URL
const headers = { 'Content-Type': 'application/json', 'X-RapidAPI-Key': process.env.JUDGE0_API_KEY }
assert(base && headers['X-RapidAPI-Key'], 'Judge0 connection settings are missing')

async function request(path, body) {
  const response = await fetch(`${base}${path}`, {
    headers, signal: AbortSignal.timeout(15000),
    ...(body ? { method: 'POST', body: JSON.stringify(body) } : {}),
  })
  assert(response.ok, `Judge0 HTTP ${response.status}`)
  return response.json()
}

const unauthorized = await fetch(`${base}/submissions?fields=status`, { signal: AbortSignal.timeout(15000) })
assert.equal(unauthorized.status, 401, 'Judge0 must reject unauthenticated submissions access')
await unauthorized.body?.cancel()
const languages = await request('/languages')
const programs = [
  [/^C \(GCC/, '#include <stdio.h>\nint main(){int a,b;if(scanf("%d%d",&a,&b)!=2)return 1;printf("%d\\n",a+b);return 0;}'],
  [/^C\+\+ \(GCC/, '#include <iostream>\nint main(){int a,b;std::cin>>a>>b;std::cout<<a+b<<"\\n";}'],
  [/^Java /, 'import java.util.Scanner; public class Main { public static void main(String[] args) { Scanner s=new Scanner(System.in); System.out.println(s.nextInt()+s.nextInt()); } }'],
  [/^Python \(3\./, 'import sys\ndata = sys.stdin.read().split()\nprint(int(data[0]) + int(data[1]))\n'],
]
for (const [pattern, source_code] of programs) {
  const language = languages.find(item => pattern.test(item.name))
  assert(language, `Judge0 language is missing: ${pattern}`)
  const { token } = await request('/submissions?base64_encoded=false&wait=false', {
    language_id: language.id, source_code, stdin: '1 2\n', expected_output: '3\n',
  })
  assert(typeof token === 'string', 'Judge0 submission did not return a token')
  const deadline = Date.now() + 60000
  let result
  do {
    await sleep(1000)
    result = await request(`/submissions/${encodeURIComponent(token)}?base64_encoded=false&fields=status,stdout,stderr,compile_output,message`)
  } while ([1, 2].includes(result.status?.id) && Date.now() < deadline)
  if (result.status?.id !== 3) {
    console.error(JSON.stringify({
      language: language.name, status: result.status,
      compileOutput: result.compile_output?.slice(0, 4000),
      stderr: result.stderr?.slice(0, 2000), message: result.message,
    }, null, 2))
  }
  assert.equal(result.status?.id, 3, `${language.name}: ${result.status?.description ?? 'missing status'}`)
  assert.equal(result.stdout?.trim(), '3', `${language.name}: unexpected output`)
  console.log(`PASS: ${language.name}`)
}
