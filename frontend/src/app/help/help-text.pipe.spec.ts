import { HelpTextPipe } from './help-text.pipe';

describe('HelpTextPipe', () => {
  const pipe = new HelpTextPipe();

  it('turns “quoted” on-screen labels into label parts and keeps the surrounding text', () => {
    expect(pipe.transform('Tap “Submit attendance”, then “Close scanner”.')).toEqual([
      { text: 'Tap ', label: false },
      { text: 'Submit attendance', label: true },
      { text: ', then ', label: false },
      { text: 'Close scanner', label: true },
      { text: '.', label: false },
    ]);
  });

  it('returns plain text unchanged', () => {
    expect(pipe.transform('No labels here.')).toEqual([{ text: 'No labels here.', label: false }]);
  });
});
