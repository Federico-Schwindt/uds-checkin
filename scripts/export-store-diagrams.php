<?php
// Read-only: renders the store's "how to measure" drawing for every category that has one.
$app = '/home/u578586702/domains/universaldriveshafts.com/uds-app';
require $app . '/vendor/autoload.php';
$a = require $app . '/bootstrap/app.php';
$a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
$out = $argv[1];
$rc = new ReflectionClass(App\Support\Measure\Diagram::class);
$family = $rc->getConstant('FAMILY');
$cat = app(App\Services\CatalogService::class);
$css = '.md-svg{font-family:Barlow,Arial,sans-serif}.md-part{fill:#eef1f6;stroke:#1b2433;stroke-width:1.5;stroke-linejoin:round}.md-outline{fill:none;stroke:#1b2433;stroke-width:1.5;stroke-linejoin:round}.md-cut{stroke:none}.md-void{fill:#fff;stroke:none}.md-hole{fill:#fff;stroke:#1b2433;stroke-width:1.2}.md-ball{stroke:#4a5568;stroke-width:.6}.md-line{fill:none;stroke:#1b2433;stroke-width:1.1}.md-edge{fill:none;stroke:#46536a;stroke-width:.7}.md-thin{fill:none;stroke:#5c6879;stroke-width:.7}.md-hid{fill:none;stroke:#5c6879;stroke-width:.8;stroke-dasharray:4.5 2.5}.md-cl{fill:none;stroke:#8d98aa;stroke-width:.6;stroke-dasharray:14 3 2.5 3}.md-ph{fill:none;stroke:#8d98aa;stroke-width:.9;stroke-dasharray:12 3 2 3 2 3}.md-note{fill:#5c6879;font-size:10px;letter-spacing:.08em;text-transform:uppercase}.md-dim{color:#1246AB}.md-ext{stroke:currentColor;stroke-width:.6;opacity:.65}.md-dl{stroke:currentColor;stroke-width:.9;fill:none}.md-arw{fill:currentColor}.md-badge-o{fill:#fff;stroke:currentColor;stroke-width:1.4}.md-badge text{fill:currentColor;font-size:11.5px;font-weight:600}.md-hi{fill:none;stroke:currentColor;stroke-width:2.6;opacity:0}';
$index = [];
foreach ($family as $slug => $fn) {
    try {
        $schema = $cat->categorySchema($slug);
        $cols = $schema['columns'] ?? [];
        $keys = array_column($cols, 'key');
        $term = DB::table('wp_terms')->where('slug', $slug)->value('name');
        $name = html_entity_decode((string) ($term ?: $slug));
        $m = App\Support\Measure\Diagram::for($slug, $keys, null, 'How to measure ' . $name);
        if (!$m) { fwrite(STDERR, "none: $slug\n"); continue; }
        $svg = App\Support\Measure\Sketch::uniq($m['svg']);
        $svg = preg_replace('/<defs>/', '<style>' . $css . '</style><defs>', $svg, 1);
        if (!preg_match('/viewBox="0 0 ([\d.]+) ([\d.]+)"/', $svg, $vb)) { fwrite(STDERR, "novb: $slug\n"); continue; }
        $svg = preg_replace('/<svg class="md-svg"/', '<svg class="md-svg" width="' . $vb[1] . '" height="' . $vb[2] . '"', $svg, 1);
        file_put_contents("$out/$slug.svg", $svg);
        $labels = [];
        foreach ($cols as $c) $labels[$c['key']] = $c['label'] ?? $cat->attrLabel($c['key']);
        $legend = [];
        foreach ($m['codes'] as $k => $letter) $legend[] = ['letter' => $letter, 'key' => $k, 'label' => html_entity_decode((string) ($labels[$k] ?? $cat->attrLabel($k)))];
        $index[] = ['slug' => $slug, 'name' => $name, 'w' => (float) $vb[1], 'h' => (float) $vb[2], 'legend' => $legend, 'bytes' => strlen($svg)];
    } catch (Throwable $e) { fwrite(STDERR, "ERR $slug: " . $e->getMessage() . "\n"); }
}
file_put_contents("$out/index.json", json_encode($index, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES));
echo count($index) . " diagrams\n";
