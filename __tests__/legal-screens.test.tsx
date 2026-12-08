/**
 * The Privacy, Help & Support and About screens.
 *
 * None of these three mocks the auth store or the Supabase client, and that is
 * the point: config/supabase throws on import when the environment has no
 * credentials, so a screen that reached for an account would fail here. Every
 * test below therefore also proves the screen renders with nobody signed in.
 */
import React from 'react';
import { ScrollView } from 'react-native';
import { render, screen, fireEvent } from '@testing-library/react-native';

const mockBack = jest.fn();
const mockReplace = jest.fn();
const mockCanGoBack = jest.fn(() => true);

jest.mock('expo-router', () => ({
  useRouter: () => ({
    back: mockBack,
    push: jest.fn(),
    replace: mockReplace,
    canGoBack: () => mockCanGoBack(),
  }),
}));

// expo-font's loaded-font registry is not initialised under jest-expo, so the
// real icon set throws on construction.
jest.mock('@expo/vector-icons', () => ({ Ionicons: () => null }));

jest.mock('expo-constants', () => ({
  __esModule: true,
  default: { expoConfig: { version: '4.5.6' } },
}));

import AboutScreen from '@/app/(modals)/about';
import HelpScreen from '@/app/(modals)/help';
import PrivacyScreen from '@/app/(modals)/privacy';
import {
  ABOUT_SECTIONS,
  FAQ_ITEMS,
  PRIVACY_POLICY_REVIEW_NOTICE,
  PRIVACY_POLICY_SECTIONS,
} from '@/lib/legal';

beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack.mockReturnValue(true);
});

/**
 * A notification or a deep link can make one of these the first screen in the
 * stack, and router.back() from the bottom of a stack does nothing at all —
 * which would leave the reader with a close button that refuses to close.
 */
describe.each([
  ['Privacy Policy', () => <PrivacyScreen />],
  ['Help & Support', () => <HelpScreen />],
  ['About Sacred', () => <AboutScreen />],
])('%s opened with nothing behind it', (title, renderScreen) => {
  it('still leaves, by going to Settings', () => {
    mockCanGoBack.mockReturnValue(false);
    render(renderScreen());

    fireEvent.press(screen.getByLabelText(`Close ${title}`));

    expect(mockReplace).toHaveBeenCalledWith('/(tabs)/settings');
    expect(mockBack).not.toHaveBeenCalled();
  });
});

describe('the privacy policy screen', () => {
  it('shows every section of the policy, not a link to one', () => {
    render(<PrivacyScreen />);

    for (const section of PRIVACY_POLICY_SECTIONS) {
      expect(screen.getByText(section.heading)).toBeTruthy();
      expect(screen.getByText(section.paragraphs[0])).toBeTruthy();
    }
  });

  it('says when the policy was last updated, from the stored date', () => {
    render(<PrivacyScreen />);
    expect(screen.getByText(/Last updated 7 December 2026/)).toBeTruthy();
  });

  it('flags that the policy still needs a qualified review', () => {
    render(<PrivacyScreen />);
    expect(screen.getByText(PRIVACY_POLICY_REVIEW_NOTICE)).toBeTruthy();
  });

  it('scrolls, because the policy is longer than a screen', () => {
    render(<PrivacyScreen />);
    expect(screen.UNSAFE_queryAllByType(ScrollView).length).toBeGreaterThan(0);
  });

  it('can be dismissed', () => {
    render(<PrivacyScreen />);

    fireEvent.press(screen.getByLabelText('Close Privacy Policy'));

    expect(mockBack).toHaveBeenCalled();
  });
});

describe('the help screen', () => {
  it('lists every question', () => {
    render(<HelpScreen />);

    for (const item of FAQ_ITEMS) {
      expect(screen.getByText(item.question)).toBeTruthy();
    }
  });

  it('keeps the answers collapsed until a question is tapped', () => {
    render(<HelpScreen />);
    expect(screen.queryByText(FAQ_ITEMS[0].answer[0])).toBeNull();
  });

  it('shows the answer to the question that was tapped', () => {
    render(<HelpScreen />);

    fireEvent.press(screen.getByText(FAQ_ITEMS[0].question));

    expect(screen.getByText(FAQ_ITEMS[0].answer[0])).toBeTruthy();
  });

  it('closes the answer when the same question is tapped again', () => {
    render(<HelpScreen />);

    fireEvent.press(screen.getByText(FAQ_ITEMS[0].question));
    fireEvent.press(screen.getByText(FAQ_ITEMS[0].question));

    expect(screen.queryByText(FAQ_ITEMS[0].answer[0])).toBeNull();
  });

  it('closes the open answer when a different question is tapped', () => {
    render(<HelpScreen />);

    fireEvent.press(screen.getByText(FAQ_ITEMS[0].question));
    fireEvent.press(screen.getByText(FAQ_ITEMS[1].question));

    expect(screen.queryByText(FAQ_ITEMS[0].answer[0])).toBeNull();
    expect(screen.getByText(FAQ_ITEMS[1].answer[0])).toBeTruthy();
  });

  /**
   * Without this a screen reader announces a row that visibly expands as an
   * ordinary button, giving the user no way to know an answer appeared.
   */
  it('tells a screen reader whether a question is expanded', () => {
    render(<HelpScreen />);
    const question = screen.getByLabelText(FAQ_ITEMS[0].question);

    expect(question.props.accessibilityState).toMatchObject({ expanded: false });

    fireEvent.press(question);

    expect(screen.getByLabelText(FAQ_ITEMS[0].question).props.accessibilityState).toMatchObject({
      expanded: true,
    });
  });

  it('scrolls, because the questions are longer than a screen', () => {
    render(<HelpScreen />);
    expect(screen.UNSAFE_queryAllByType(ScrollView).length).toBeGreaterThan(0);
  });

  it('can be dismissed', () => {
    render(<HelpScreen />);

    fireEvent.press(screen.getByLabelText('Close Help & Support'));

    expect(mockBack).toHaveBeenCalled();
  });
});

describe('the about screen', () => {
  it('says what Sacred is', () => {
    render(<AboutScreen />);

    for (const section of ABOUT_SECTIONS) {
      expect(screen.getByText(section.heading)).toBeTruthy();
      expect(screen.getByText(section.paragraphs[0])).toBeTruthy();
    }
  });

  /**
   * The version and bundle id are what make a tester's bug report actionable:
   * without them nobody can tell which build the report is about.
   */
  it('shows the real version of this build and the bundle id', () => {
    render(<AboutScreen />);

    expect(screen.getByText('Version 4.5.6')).toBeTruthy();
    expect(screen.getByText('com.eidos.sacred-mobile-app')).toBeTruthy();
  });

  it('reaches the privacy policy and the FAQ from here too', () => {
    render(<AboutScreen />);

    expect(screen.getByLabelText('Privacy Policy')).toBeTruthy();
    expect(screen.getByLabelText('Help & Support')).toBeTruthy();
  });

  it('scrolls', () => {
    render(<AboutScreen />);
    expect(screen.UNSAFE_queryAllByType(ScrollView).length).toBeGreaterThan(0);
  });

  it('can be dismissed', () => {
    render(<AboutScreen />);

    fireEvent.press(screen.getByLabelText('Close About Sacred'));

    expect(mockBack).toHaveBeenCalled();
  });
});
