terraform {
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }
}

provider "aws" {
  region = "ap-south-1"
} 
resource "aws_vpc" "smartmart_vpc" {
  cidr_block           = "10.0.0.0/16"
  enable_dns_support   = true
  enable_dns_hostnames = true

  tags = {
    Name = "SmartMart-VPC"
  }
}
resource "aws_subnet" "smartmart_public_subnet" {
  vpc_id                  = aws_vpc.smartmart_vpc.id
  cidr_block              = "10.0.1.0/24"
  map_public_ip_on_launch = true

  tags = {
    Name = "SmartMart-Public-Subnet"
  }
}
resource "aws_internet_gateway" "smartmart_igw" {
  vpc_id = aws_vpc.smartmart_vpc.id

  tags = {
    Name = "SmartMart-IGW"
  }
}
resource "tls_private_key" "smartmart_key" {
  algorithm = "RSA"
  rsa_bits  = 4096
}
# 4. Create Public Route Table
resource "aws_route_table" "smartmart_public_rt" {
  vpc_id = aws_vpc.smartmart_vpc.id

  route {
    cidr_block = "0.0.0.0/0"
    gateway_id = aws_internet_gateway.smartmart_igw.id
  }

  tags = {
    Name = "SmartMart-Public-RT"
  }
}

resource "aws_key_pair" "smartmart_key" {
  key_name   = "SmartMart-Key"
  public_key = tls_private_key.smartmart_key.public_key_openssh
}

resource "local_sensitive_file" "smartmart_private_key" {
  content         = tls_private_key.smartmart_key.private_key_pem
  filename        = "${path.module}/SmartMart-Key.pem"
  file_permission = "0600"
}
resource "aws_route_table_association" "smartmart_public_association" {
  subnet_id      = aws_subnet.smartmart_public_subnet.id
  route_table_id = aws_route_table.smartmart_public_rt.id
}
resource "aws_security_group" "smartmart_sg" {
  name        = "SmartMart-SG"
  description = "Security group for SmartMart EC2"
  vpc_id      = aws_vpc.smartmart_vpc.id

  # SSH access
  ingress {
    description = "SSH access"
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # HTTP access
  ingress {
    description = "HTTP access"
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }

  # Outbound internet access
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "SmartMart-SG"
  }
}
# 7. Create SmartMart EC2 Instance
resource "aws_instance" "smartmart_ec2" {
  ami                    = "ami-0f5ee92e2d63afc18"
  instance_type          = "t3.medium"
  subnet_id              = aws_subnet.smartmart_public_subnet.id
  vpc_security_group_ids = [aws_security_group.smartmart_sg.id]
  key_name               = aws_key_pair.smartmart_key.key_name

  associate_public_ip_address = false

  root_block_device {
    volume_size = 20
    volume_type = "gp3"
  }

  tags = {
    Name = "SmartMart-EC2"
  }
}