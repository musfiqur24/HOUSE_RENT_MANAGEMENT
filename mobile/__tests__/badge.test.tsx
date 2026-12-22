import { render } from "@testing-library/react-native";
import { Badge } from "../src/components/ui/primitives";
import { ThemeProvider } from "../src/theme/ThemeProvider";

describe("Badge", () => {
  it("renders its label", async () => {
    const { getByText } = await render(
      <ThemeProvider>
        <Badge label="PAID" tone="green" />
      </ThemeProvider>
    );
    expect(getByText("PAID")).toBeTruthy();
  });
});
