import "./style.css";
export const metadata = { title: "ad-auth playground" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <main>
          <header>
            ad-auth <span>/ Playground</span>
          </header>
          {children}
        </main>
      </body>
    </html>
  );
}
