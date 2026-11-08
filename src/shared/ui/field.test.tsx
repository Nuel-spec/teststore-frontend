import { render, screen } from '@testing-library/react';
import { Field } from './field';
import { Button } from './button';
import userEvent from '@testing-library/user-event';

it('associates a field with its label, hint, and validation error', () => {
  render(
    <>
      <p id="hint">Use your work email.</p>
      <Field
        label="Email"
        aria-describedby="hint"
        error="Enter a valid email."
      />
    </>,
  );
  const input = screen.getByRole('textbox', { name: 'Email' });
  expect(input).toHaveAccessibleDescription(
    'Use your work email. Enter a valid email.',
  );
  expect(input).toHaveAttribute('aria-invalid', 'true');
});

it('prevents disabled button actions and defaults to a non-submit button', async () => {
  const onClick = vi.fn();
  render(
    <Button disabled onClick={onClick}>
      Save
    </Button>,
  );
  const button = screen.getByRole('button', { name: 'Save' });
  await userEvent.click(button);
  expect(onClick).not.toHaveBeenCalled();
  expect(button).toHaveAttribute('type', 'button');
});
