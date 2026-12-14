import assert from 'node:assert/strict'
import { test } from 'node:test'
import { judge0Service } from '../../../lib/judge0'
import type { GeneratedQuestion } from '../schemas/generated-question.schema'
import { calibrateTeacherProgrammingQuestions } from './teacher-programming-calibration'

function mixedQuestions(): GeneratedQuestion[] {
  return [
    {
      title: 'Ngôn ngữ C++ hỗ trợ kiểu dữ liệu nào sau đây?',
      content: 'Ngôn ngữ C++ hỗ trợ kiểu dữ liệu nào sau đây?',
      explanation: 'int là kiểu số nguyên cơ bản trong C++.',
      type: 'SINGLE_CHOICE',
      difficulty: 'EASY',
      difficultyReason: 'Kiến thức nhận biết cơ bản.',
      language: null,
      options: [
        { content: 'int', isCorrect: true },
        { content: 'var', isCorrect: false },
        { content: 'def', isCorrect: false },
        { content: 'func', isCorrect: false },
      ],
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      maxCodeSizeKb: 256,
      testCases: [],
      referenceSolution: null,
    },
    {
      title: 'Đếm số từ trong dòng văn bản',
      content: [
        '### Mô tả bài toán',
        'Đếm số từ trong một dòng văn bản.',
        '### Ví dụ mẫu',
        'Input:',
        '```',
        'Lap trinh C++ co ban',
        '```',
        'Output:',
        '```',
        '3',
        '```',
      ].join('\n'),
      explanation: 'Dùng stringstream tách các từ theo khoảng trắng.',
      type: 'PROGRAMMING',
      difficulty: 'EASY',
      difficultyReason: 'Áp dụng tách chuỗi cơ bản.',
      language: 'CPP',
      options: [],
      timeLimitMs: 2000,
      memoryLimitMb: 256,
      maxCodeSizeKb: 256,
      testCases: [
        { input: 'Lap trinh C++ co ban', expectedOutput: '3', isHidden: false },
        { input: 'Hello World', expectedOutput: '9', isHidden: true },
      ],
      referenceSolution: '#iostream\n#sstream\n#using namespace std;\nint main(){ string s,w; getline(cin,s); stringstream ss(s); int c=0; while(ss>>w) c++; cout<<c; }',
    },
  ]
}

test('calibrateTeacherProgrammingQuestions calibrates PROGRAMMING in mixed sets, syncs sample output, repairs C++ directives, and strips referenceSolution', async (context) => {
  let seenCode = ''
  let calls = 0
  context.mock.method(judge0Service, 'submitAndPoll', async (submission: { source_code: string; stdin?: string }) => {
    calls += 1
    seenCode = submission.source_code
    const count = String((submission.stdin ?? '').trim().split(/\s+/).filter(Boolean).length)
    return {
      stdout: `${count}\n`, stderr: null, compile_output: null, message: null,
      status: { id: 4, description: 'Wrong Answer' }, time: '0.01', memory: 1024,
    }
  })

  const result = await calibrateTeacherProgrammingQuestions(mixedQuestions())
  assert.equal(calls, 2)
  assert.match(seenCode, /#include <iostream>/)
  assert.match(seenCode, /#include <sstream>/)
  assert.match(seenCode, /^using namespace std;/m)
  assert.equal('referenceSolution' in result[0], false)
  assert.equal('referenceSolution' in result[1], false)
  assert.deepEqual(result[1].testCases, [
    { input: 'Lap trinh C++ co ban', expectedOutput: '5', isHidden: false },
    { input: 'Hello World', expectedOutput: '2', isHidden: true },
  ])
  assert.match(result[1].content, /Output:\n```\n5\n```/)
})
