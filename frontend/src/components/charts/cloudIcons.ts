/**
 * cloudIcons.ts
 *
 * Central registry of real cloud-provider icon paths (AWS / Azure / GCP).
 * All icons are imported via Vite's asset pipeline so they get hashed URLs in prod.
 *
 * Usage:
 *   import { CLOUD_ICONS } from './cloudIcons';
 *   <img src={CLOUD_ICONS.aws.ec2} width={40} height={40} />
 */

// ── AWS ────────────────────────────────────────────────────────────────────────
import awsEc2 from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Compute/48/Arch_Amazon-EC2_48.svg';
import awsLambda from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Compute/48/Arch_AWS-Lambda_48.svg';
import awsFargate from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Containers/48/Arch_AWS-Fargate_48.svg';
import awsEks from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Containers/48/Arch_Amazon-Elastic-Kubernetes-Service_48.svg';
import awsEcs from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Containers/48/Arch_Amazon-Elastic-Container-Service_48.svg';
import awsEcr from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Containers/48/Arch_Amazon-Elastic-Container-Registry_48.svg';
import awsRds from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Databases/48/Arch_Amazon-RDS_48.svg';
import awsAurora from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Databases/48/Arch_Amazon-Aurora_48.svg';
import awsDynamodb from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Databases/48/Arch_Amazon-DynamoDB_48.svg';
import awsElasticache from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Databases/48/Arch_Amazon-ElastiCache_48.svg';
import awsS3 from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Storage/48/Arch_Amazon-Simple-Storage-Service_48.svg';
import awsElb from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Networking-Content-Delivery/48/Arch_Elastic-Load-Balancing_48.svg';
import awsCloudfront from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Networking-Content-Delivery/48/Arch_Amazon-CloudFront_48.svg';
import awsApiGateway from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Networking-Content-Delivery/48/Arch_Amazon-API-Gateway_48.svg';
import awsRoute53 from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Networking-Content-Delivery/48/Arch_Amazon-Route-53_48.svg';
import awsVpc from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Networking-Content-Delivery/48/Arch_Amazon-Virtual-Private-Cloud_48.svg';
import awsWaf from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Security-Identity/48/Arch_AWS-WAF_48.svg';
import awsIam from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Security-Identity/48/Arch_AWS-Identity-and-Access-Management_48.svg';
import awsCognito from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Security-Identity/48/Arch_Amazon-Cognito_48.svg';
import awsSecretsManager from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Security-Identity/48/Arch_AWS-Secrets-Manager_48.svg';
import awsShield from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Security-Identity/48/Arch_AWS-Shield_48.svg';
import awsSqs from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Application-Integration/48/Arch_Amazon-Simple-Queue-Service_48.svg';
import awsSns from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Application-Integration/48/Arch_Amazon-Simple-Notification-Service_48.svg';
import awsEventbridge from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Application-Integration/48/Arch_Amazon-EventBridge_48.svg';
import awsBedrock from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Artificial-Intelligence/48/Arch_Amazon-Bedrock_48.svg';
import awsSagemaker from '@/assets/icons/aws-icons/Architecture-Service-Icons_01302026/Arch_Artificial-Intelligence/48/Arch_Amazon-SageMaker-AI_48.svg';
import awsCloudLogo from '@/assets/icons/aws-icons/Architecture-Group-Icons_01302026/AWS-Cloud_32.svg';
import awsVpcGroup from '@/assets/icons/aws-icons/Architecture-Group-Icons_01302026/Virtual-private-cloud-VPC_32.svg';
import awsPublicSubnet from '@/assets/icons/aws-icons/Architecture-Group-Icons_01302026/Public-subnet_32.svg';
import awsPrivateSubnet from '@/assets/icons/aws-icons/Architecture-Group-Icons_01302026/Private-subnet_32.svg';

// ── Azure ──────────────────────────────────────────────────────────────────────
import azureVm from '@/assets/icons/azure-icons/Icons/compute/10021-icon-service-Virtual-Machine.svg';
import azureAks from '@/assets/icons/azure-icons/Icons/compute/10023-icon-service-Kubernetes-Services.svg';
import azureFunctions from '@/assets/icons/azure-icons/Icons/compute/10029-icon-service-Function-Apps.svg';
import azureAppService from '@/assets/icons/azure-icons/Icons/compute/10035-icon-service-App-Services.svg';
import azureContainerInstances from '@/assets/icons/azure-icons/Icons/compute/10104-icon-service-Container-Instances.svg';
import azureSqlDb from '@/assets/icons/azure-icons/Icons/databases/10130-icon-service-SQL-Database.svg';
import azureCosmosDb from '@/assets/icons/azure-icons/Icons/databases/10121-icon-service-Azure-Cosmos-DB.svg';
import azurePostgres from '@/assets/icons/azure-icons/Icons/databases/10131-icon-service-Azure-Database-PostgreSQL-Server.svg';
import azureMysql from '@/assets/icons/azure-icons/Icons/databases/10122-icon-service-Azure-Database-MySQL-Server.svg';
import azureRedis from '@/assets/icons/azure-icons/Icons/databases/10137-icon-service-Cache-Redis.svg';
import azureStorageAccount from '@/assets/icons/azure-icons/Icons/storage/10086-icon-service-Storage-Accounts.svg';
import azureVnet from '@/assets/icons/azure-icons/Icons/networking/10061-icon-service-Virtual-Networks.svg';
import azureLoadBalancer from '@/assets/icons/azure-icons/Icons/networking/10062-icon-service-Load-Balancers.svg';
import azureAppGateway from '@/assets/icons/azure-icons/Icons/networking/10076-icon-service-Application-Gateways.svg';
import azureFirewall from '@/assets/icons/azure-icons/Icons/networking/10084-icon-service-Firewalls.svg';
import azureFrontDoor from '@/assets/icons/azure-icons/Icons/networking/10073-icon-service-Front-Door-and-CDN-Profiles.svg';
import azurePublicIp from '@/assets/icons/azure-icons/Icons/networking/10069-icon-service-Public-IP-Addresses.svg';
import azureKeyVault from '@/assets/icons/azure-icons/Icons/security/10245-icon-service-Key-Vaults.svg';
import azureDefenderCloud from '@/assets/icons/azure-icons/Icons/security/10241-icon-service-Microsoft-Defender-for-Cloud.svg';
import azureOpenAi from '@/assets/icons/azure-icons/Icons/ai + machine learning/03438-icon-service-Azure-OpenAI.svg';
import azureMlStudio from '@/assets/icons/azure-icons/Icons/ai + machine learning/10166-icon-service-Machine-Learning.svg';

// ── GCP ────────────────────────────────────────────────────────────────────────
import gcpComputeEngine from '@/assets/icons/gcp-icons/Compute Engine/SVG/ComputeEngine-512-color-rgb.svg';
import gcpCloudRun from '@/assets/icons/gcp-icons/Cloud Run/SVG/CloudRun-512-color-rgb.svg';
import gcpGke from '@/assets/icons/gcp-icons/GKE/SVG/GKE-512-color.svg';
import gcpCloudStorage from '@/assets/icons/gcp-icons/Cloud Storage/SVG/Cloud_Storage-512-color.svg';
import gcpBigquery from '@/assets/icons/gcp-icons/BigQuery/SVG/BigQuery-512-color.svg';
import gcpVertexAi from '@/assets/icons/gcp-icons/Vertex AI/SVG/VertexAI-512-color.svg';
import gcpAlloyDb from '@/assets/icons/gcp-icons/AlloyDB/SVG/AlloyDB-512-color.svg';
import gcpCloudSpanner from '@/assets/icons/gcp-icons/Cloud Spanner/SVG/CloudSpanner-512-color.svg';
import gcpCloudSql from '@/assets/icons/gcp-icons/Cloud SQL/SVG/CloudSQL-512-color.svg';

export const CLOUD_ICONS = {
  aws: {
    // Compute
    ec2: awsEc2,
    lambda: awsLambda,
    fargate: awsFargate,
    eks: awsEks,
    ecs: awsEcs,
    ecr: awsEcr,
    // Databases
    rds: awsRds,
    aurora: awsAurora,
    dynamodb: awsDynamodb,
    elasticache: awsElasticache,
    // Storage
    s3: awsS3,
    // Networking
    elb: awsElb,
    cloudfront: awsCloudfront,
    apiGateway: awsApiGateway,
    route53: awsRoute53,
    vpc: awsVpc,
    // Security
    waf: awsWaf,
    iam: awsIam,
    cognito: awsCognito,
    secretsManager: awsSecretsManager,
    shield: awsShield,
    // Integration
    sqs: awsSqs,
    sns: awsSns,
    eventbridge: awsEventbridge,
    // AI
    bedrock: awsBedrock,
    sagemaker: awsSagemaker,
    // Group icons
    cloudLogo: awsCloudLogo,
    vpcGroup: awsVpcGroup,
    publicSubnet: awsPublicSubnet,
    privateSubnet: awsPrivateSubnet,
  },
  azure: {
    // Compute
    vm: azureVm,
    aks: azureAks,
    functions: azureFunctions,
    appService: azureAppService,
    containerInstances: azureContainerInstances,
    // Databases
    sqlDb: azureSqlDb,
    cosmosDb: azureCosmosDb,
    postgres: azurePostgres,
    mysql: azureMysql,
    redis: azureRedis,
    // Storage
    storageAccount: azureStorageAccount,
    // Networking
    vnet: azureVnet,
    loadBalancer: azureLoadBalancer,
    appGateway: azureAppGateway,
    firewall: azureFirewall,
    frontDoor: azureFrontDoor,
    publicIp: azurePublicIp,
    // Security
    keyVault: azureKeyVault,
    defenderCloud: azureDefenderCloud,
    // AI
    openAi: azureOpenAi,
    mlStudio: azureMlStudio,
  },
  gcp: {
    computeEngine: gcpComputeEngine,
    cloudRun: gcpCloudRun,
    gke: gcpGke,
    cloudStorage: gcpCloudStorage,
    bigquery: gcpBigquery,
    vertexAi: gcpVertexAi,
    alloyDb: gcpAlloyDb,
    cloudSpanner: gcpCloudSpanner,
    cloudSql: gcpCloudSql,
  },
} as const;

export type CloudProvider = 'aws' | 'azure' | 'gcp' | 'generic';
