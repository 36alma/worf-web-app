// @vitest-environment jsdom
import {act, cleanup, fireEvent, render, screen} from '@testing-library/react';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '../Tabs';

const animate = vi.fn();
/** Where each tab is on the screen, by its text. */
const places: Record<string, {left: number; width: number}> = {
  Lista: {left: 0, width: 50},
  Naptár: {left: 60, width: 100},
  Rejtett: {left: 0, width: 0}
};
const reduceMotion = (matches: boolean) => {
  window.matchMedia = vi.fn().mockReturnValue({matches}) as never;
};

beforeEach(() => {
  reduceMotion(false);
  animate.mockReset();
  Element.prototype.animate = animate as never;
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const {left, width} = places[this.textContent ?? ''] ?? {left: 0, width: 0};
    return new DOMRect(left, 0, width, width && 30);
  });
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const renderTabs = (selected: string, indicator?: boolean) =>
  render(
    <Tabs defaultValue={selected}>
      <TabsList indicator={indicator}>
        {Object.keys(places).map((name) => (
          <TabsTrigger key={name} value={name}>
            {name}
          </TabsTrigger>
        ))}
      </TabsList>
      <TabsContent value="Naptár">Decemberi események</TabsContent>
    </Tabs>
  );

/** The mark moves once the page has changed, which the browser reports a moment later. */
const select = (name: string) =>
  act(async () => {
    fireEvent.mouseDown(screen.getByRole('tab', {name}), {button: 0});
  });

it('slides the mark over from the tab that was selected before', async () => {
  renderTabs('Lista');
  expect(animate).not.toHaveBeenCalled();

  await select('Naptár');
  expect(animate).toHaveBeenCalledOnce();
  expect(animate.mock.contexts[0]).toBe(screen.getByRole('tab', {name: 'Naptár'}));
  const [[from], options] = animate.mock.calls[0];
  expect(from).toEqual({transform: 'translate(-60px, 0px) scale(0.5, 1)'});
  expect(options).toMatchObject({pseudoElement: '::before'});
  expect(screen.getByText('Decemberi események')).toBeTruthy();
});

it('has nowhere to slide from when that tab cannot be seen', async () => {
  renderTabs('Rejtett');
  await select('Lista');
  expect(animate).not.toHaveBeenCalled();
});

it('stays still when the user asked for less motion', async () => {
  reduceMotion(true);
  renderTabs('Lista');
  await select('Naptár');
  expect(animate).not.toHaveBeenCalled();
});

it('stays still when the indicator is turned off', async () => {
  renderTabs('Lista', false);
  await select('Naptár');
  expect(animate).not.toHaveBeenCalled();
});
