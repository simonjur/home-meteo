import { expect, test } from 'vitest';
import { parseOptions, parseReading, parseViewport } from '../src/request.ts';

const options = (query: string) => parseOptions(new URLSearchParams(query), 'en');
const viewport = (query: string) => parseViewport(new URLSearchParams(query));

test('reads all options', () => {
  expect(options('style=poster&rotate=270&board=-2&battery=82&charging=1&ip=192.168.1.20&wifi=0&age=7')).toEqual({
    style: 'poster',
    rotation: 270,
    language: 'en',
    board: -2,
    battery: { level: 82, charging: true },
    network: { ip: '192.168.1.20', wifi: 0 },
    age: 7,
  });
});

test.each([
  '',
  'style=other&rotate=45',
  'style=modern',
  'style=toString',
  'style=',
  'board=abc',
  'board=1.5',
  'board=12345678',
  'board=',
  'battery=',
  'battery=101',
  'battery=-1',
  'battery=abc',
  'charging=1',
  'wifi=101',
  'wifi=x',
  'ip=',
  'ip=1.2.3',
  'ip=<script>',
  'ip=x1.2.3.4',
  'ip=1.2.3.4<b>',
  'ip=1.2.3.4%0A',
  'age=',
  'age=-1',
  'age=1.5',
  'age=1000',
  'age=<b>',
])('ignores invalid options: %s', (query) => {
  expect(options(query)).toEqual({ style: 'tiles', rotation: 0, language: 'en' });
});

test('reads partial device status, both rotations and the limits', () => {
  expect(options('rotate=90').rotation).toBe(90);
  expect(options('board=12').board).toBe(12);
  expect(options('age=10').age).toBe(10);
  expect(options('battery=100&charging=0').battery).toEqual({ level: 100, charging: false });
  expect(options('ip=192.168.1.20').network).toEqual({ ip: '192.168.1.20', wifi: undefined });
  expect(options('wifi=100').network).toEqual({ ip: undefined, wifi: 100 });
});

test('accepts only reasonable image sizes', () => {
  expect(viewport('w=1072&h=1448.4')).toEqual({ width: 1072, height: 1448 });
  for (const query of ['', 'w=1072', 'w=99&h=500', 'w=500&h=4001', 'w=a&h=b', 'w=Infinity&h=500']) {
    expect(viewport(query)).toBeUndefined();
  }
});

test('accepts only complete and possible readings', () => {
  expect(parseReading('{"temperature":-12.5,"humidity":0,"other":1}')).toEqual({ temperature: -12.5, humidity: 0 });
  for (const body of [
    '{"humidity":50}',
    '{"temperature":"20","humidity":50}',
    '{"temperature":100,"humidity":50}',
    'null',
    '[]',
  ]) {
    expect(() => parseReading(body)).toThrow('temperature');
  }
  for (const body of ['{"temperature":20}', '{"temperature":20,"humidity":101}', '{"temperature":20,"humidity":-1}']) {
    expect(() => parseReading(body)).toThrow('humidity');
  }
  expect(() => parseReading('{')).toThrow();
});
