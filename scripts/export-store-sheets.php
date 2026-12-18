<?php
// Read-only: renders the store designer's measuring sheet for the common shaft layouts.
$app = '/home/u578586702/domains/universaldriveshafts.com/uds-app';
require $app . '/vendor/autoload.php';
$a = require $app . '/bootstrap/app.php';
$a->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap();
use App\Support\ShaftDesigner as D;
$out = $argv[1]; $index = [];
$one = [['slip','caps'],['slip','flange'],['slip','dc'],['slip','cv'],['flange','flange'],['flange','caps'],['caps','caps'],['caps','flange'],['dc','caps'],['dc','flange'],['cv','cv'],['cv','flange'],['yokeshaft','caps'],['yokeshaft','flange'],['companion','companion'],['flex','flange']];
$two = [['slip','caps'],['slip','flange'],['flange','flange'],['flange','caps'],['caps','caps']];
$jobs = [];
foreach ($one as [$f,$r]) $jobs[] = [1,$f,$r,'ujoint'];
foreach ($two as [$f,$r]) foreach (['ujoint','slipjoint','flangejoint'] as $m) $jobs[] = [2,$f,$r,$m];
foreach ($jobs as [$p,$f,$r,$m]) {
    if (!D::valid((string)$p,$f,$r,$m)) { fwrite(STDERR,"invalid $p $f $r $m\n"); continue; }
    try {
        $s = D::sheet($p,$f,$r,[],true,$m);
        $id = "$p-$f-$r" . ($p===2 ? "-$m" : '');
        $svg = App\Support\Measure\Sketch::uniq($s['svg']);
        file_put_contents("$out/$id.svg", $svg);
        preg_match('/viewBox="0 0 ([\d.]+) ([\d.]+)"/', $svg, $vb);
        $index[] = ['id'=>$id,'pieces'=>$p,'front'=>$f,'rear'=>$r,'middle'=>$p===2?$m:'','frontLabel'=>D::ENDS[$f]['label'] ?? $f,'rearLabel'=>D::ENDS[$r]['label'] ?? $r,'middleLabel'=>$p===2?D::MIDDLES[$m]['label']:'','w'=>(float)($vb[1]??0),'h'=>(float)($vb[2]??0),
            'dims'=>array_map(fn($d)=>['letter'=>$d['letter'] ?? $d[1],'text'=>html_entity_decode($d['text'] ?? $d[2])], $s['dims'])];
    } catch (Throwable $e) { fwrite(STDERR,"ERR $p $f $r $m: ".$e->getMessage()."\n"); }
}
file_put_contents("$out/index.json", json_encode($index, JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE));
echo count($index)." sheets\n";
