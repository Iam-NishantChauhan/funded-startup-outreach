import {build} from 'esbuild';
import {pathToFileURL} from 'node:url';

// The Worker uses HTTP only. DNS MX checks remain available in the Node CLI.
export function bundleHosted(fixtures){
  return build({
    entryPoints:['hosted-entry.js'],
    outfile:'roundup-site/worker/index.js',
    bundle:true,format:'esm',platform:'browser',write:!fixtures,
    loader:{'.csv':'text','.html':'text'},minify:true,legalComments:'inline',
    plugins:[{
      name:'worker-http',
      setup(builder){
        builder.onLoad({filter:/\/mx\.js$/},()=>({contents:'export async function checkMailDomains(){return {}}'}));
        if(!fixtures)return;
        builder.onResolve({filter:/^\.\/out\//},args=>({path:args.path,namespace:'fixtures'}));
        builder.onLoad({filter:/.*/,namespace:'fixtures'},({path})=>{
          if(!Object.hasOwn(fixtures,path))throw Error('Missing test fixture '+path);
          return {contents:'export default '+JSON.stringify(fixtures[path])};
        });
      }
    }]
  });
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await bundleHosted();
